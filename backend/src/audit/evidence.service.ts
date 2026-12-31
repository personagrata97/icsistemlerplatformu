import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { yetkiliMi } from '../auth/permission.util';
import { KanitKaydi, KanitKaynagi, KanitService } from '../common/kanit/kanit.service';
import { PrismaService } from '../common/prisma.service';
import { gorulebilirBulgu, gorulebilirDenetim, gozetimindeki } from './audit-access.util';
import { icerikDuzenlenebilir } from './finding-workflow';
import { FollowUpService } from './follow-up.service';
import { PORTAL_YOLU, TALEP_DOSYASI, talepYolu } from './yazisma/belge-talebi';
import { SAHA_DONEMI, SONUCA_ACIK } from './program/program-akisi';

/** Teftişin kanıt bağlanan kayıtları: bulgu, bulgu aksiyonu, program adımı, birimden istenen belge ve çalışma kâğıdı. */
@Injectable()
export class EvidenceService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private kanitlar: KanitService,
        private followUpService: FollowUpService,
    ) {}

    onModuleInit() {
        const tanimla = (tur: string, k: Omit<KanitKaynagi, 'kararYetkisi'>) => this.kanitlar.kaynakTanimla(tur, {
            ...k, kararYetkisi: 'AUDIT:FINDING_SUPERVISE', gorur: async (id, user) => yetkiliMi(user, 'AUDIT:VIEW') && k.gorur(id, user),
        });
        tanimla('BULGU', {
            gorur: async (id, user) => (await this.prisma.finding.count({ where: { AND: [{ id, isDeleted: false }, gorulebilirBulgu(user)] } })) > 0,
            gorevliKararVerir: async (id, user) => (await this.prisma.finding.count({ where: { id, audit: gozetimindeki(user) } })) > 0,
            kayit: id => this.bulgu(id, false),
            silinebilir: async id => {
                const b = await this.prisma.finding.findUnique({ where: { id }, select: { status: true, notificationDate: true } });
                return !!b && icerikDuzenlenebilir(b);
            },
        });
        tanimla('AKSIYON', {
            gorur: async (id, user) => (await this.prisma.findingAction.count({ where: { id, finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } } })) > 0,
            gorevliKararVerir: async (id, user) => (await this.prisma.findingAction.count({ where: { id, finding: { audit: gozetimindeki(user) } } })) > 0,
            kayit: async id => {
                const aksiyon = await this.prisma.findingAction.findUnique({ where: { id }, select: { findingId: true } });
                return aksiyon && this.bulgu(aksiyon.findingId, true);
            },
            kararSonrasi: (id, kabul, ad) => this.followUpService.kanitKarari(id, kabul, ad),
        });
        tanimla('PROGRAM_ADIMI', {
            gorur: async (id, user) => (await this.prisma.auditTest.count({ where: { id, program: { audit: gorulebilirDenetim(user) } } })) > 0,
            gorevliKararVerir: async (id, user) => (await this.prisma.auditTest.count({ where: { id, program: { audit: gozetimindeki(user) } } })) > 0,
            kayit: async id => {
                const adim = await this.adim(id);
                return adim && { tur: 'Audit', id: adim.program.audit.id, ad: adim.title, module: 'audit', adres: () => `/audit/audits/${adim.program.audit.id}?tab=audit_program&adim=${id}` };
            },
            silinebilir: async id => {
                const adim = await this.adim(id);
                return Boolean(adim && SONUCA_ACIK.includes(adim.status) && SAHA_DONEMI.includes(adim.program.audit.status));
            },
        });
        tanimla(TALEP_DOSYASI, {
            gorur: async (id, user) => (await this.prisma.belgeTalebi.count({ where: { id, audit: { AND: [{ isDeleted: false }, gorulebilirDenetim(user)] } } })) > 0,
            kararEngeli: async () => 'Birimden gelen belgeye denetimin İletişim sekmesinden karar verilir.',
            kayit: async id => {
                const t = await this.prisma.belgeTalebi.findUnique({ where: { id } });
                return t && { tur: 'Audit', id: t.auditId, ad: t.ad, module: 'audit', adres: birimden => (birimden ? PORTAL_YOLU : talepYolu(t)) };
            },
        });
        tanimla('CALISMA_KAGIDI', {
            gorur: async (id, user) => (await this.prisma.auditWorkpaper.count({ where: { id, audit: gorulebilirDenetim(user) } })) > 0,
            kayit: async () => null,
        });
    }

    private adim(id: string) {
        return this.prisma.auditTest.findUnique({ where: { id }, select: { title: true, status: true, program: { select: { audit: { select: { id: true, status: true } } } } } });
    }

    private async bulgu(id: string, birimin: boolean): Promise<KanitKaydi | null> {
        const b = await this.prisma.finding.findUnique({ where: { id } });
        return b && {
            tur: 'Finding', id, ad: b.code || b.title, module: 'audit',
            // Belgeyi birim yüklediyse bağlantı birim ekranına, müfettiş yüklediyse bulguya gider.
            adres: birimden => (birimin || birimden ? `/portal/TEFTIS/${id}` : `/audit/findings/${id}`),
        };
    }

    async getEvidenceChain(bulguId: string, user: any) {
        const finding = await this.prisma.finding.findFirst({
            where: { AND: [{ id: bulguId, isDeleted: false }, gorulebilirBulgu(user)] }, include: { findingActions: { select: { id: true, aksiyonTanimi: true } } },
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');
        const [directEvidences, aksiyon, programStepEvidences] = await Promise.all([
            this.kanitlar.kaynaginKanitlari('BULGU', [bulguId], user),
            this.kanitlar.kaynaginKanitlari('AKSIYON', finding.findingActions.map(a => a.id), user),
            finding.auditTestId ? this.kanitlar.kaynaginKanitlari('PROGRAM_ADIMI', [finding.auditTestId], user) : [],
        ]);
        const actionEvidences = aksiyon.map(k => ({ ...k, aksiyon: finding.findingActions.find(a => a.id === k.kaynakId)?.aksiyonTanimi }));
        return {
            findingId: bulguId, findingTitle: finding.title, findingCode: finding.code || finding.id, directEvidences, actionEvidences, programStepEvidences,
            totalCount: directEvidences.length + actionEvidences.length + programStepEvidences.length,
        };
    }
}
