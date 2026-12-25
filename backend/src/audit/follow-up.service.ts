import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { yetkiliMi } from '../auth/permission.util';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { gorulebilirBulgu, gozetimindeki } from './audit-access.util';
import { AKSIYON, AKSIYON_BITTI, aksiyonDuzeltmesi, aksiyonKarari, bitmemis, durumKosullari, gecikmis } from '../common/aksiyon';
import { BULGU, SONUCLANMIS } from './finding-workflow';
import { FindingWorkflowService } from './finding-workflow.service';
import { AksiyonDurumuDto, AksiyonDuzeltDto, AksiyonListesiDto } from '../common/aksiyon.dto';
import { aramaKosulu } from '../common/arama';
import { tarihYaz } from '../common/tarih';

const KANIT_ALANLARI = {
    yukleyen: { select: { id: true, displayName: true, title: true } },
    dogrulayan: { select: { id: true, displayName: true, title: true } },
} satisfies Prisma.EvidenceInclude;

/** Bulgu aksiyonlarının takibi: liste, teftişin aksiyon kararı ve aksiyon sonuçlarının bulguya yansıması. */
@Injectable()
export class FollowUpService {
    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private workflow: FindingWorkflowService,
    ) {}

    async list(filtre: AksiyonListesiDto, user: any) {
        const { page, pageSize, skip, take } = parsePaginationParams(filtre);
        const gorunur: Prisma.FindingActionWhereInput = { finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } };
        const kosullar = durumKosullari(filtre.durum);
        const where: Prisma.FindingActionWhereInput = {
            AND: [
                gorunur,
                ...(kosullar.length ? [{ OR: kosullar }] : []),
                aramaKosulu(filtre.ara, ['aksiyonTanimi', 'sorumlu', 'finding.code', 'finding.title', 'finding.department']),
            ],
        };
        const say = (ek: Prisma.FindingActionWhereInput) => this.prisma.findingAction.count({ where: { AND: [gorunur, ek] } });
        const [kayitlar, total, acik, incelemede, geciken, tamamlanan] = await Promise.all([
            this.prisma.findingAction.findMany({
                where, skip, take,
                include: { finding: { select: { id: true, code: true, title: true, risk: true, status: true, department: true } } },
                orderBy: [{ [filtre.sortBy ?? 'terminTarihi']: filtre.sortDir ?? 'asc' }, { id: 'asc' }],
            }),
            this.prisma.findingAction.count({ where }),
            say(bitmemis()), say({ durum: AKSIYON.KANIT_INCELEMEDE }), say(gecikmis()), say({ durum: AKSIYON.TAMAMLANDI }),
        ]);
        const kanitlar = await this.prisma.evidence.findMany({
            where: { kaynakTuru: 'AKSIYON', kaynakId: { in: kayitlar.map(k => k.id) } }, include: KANIT_ALANLARI, orderBy: { createdAt: 'desc' },
        });
        const gozetimde = await this.gozettikleri(kayitlar.map(k => k.id), user);
        const items = kayitlar.map(k => ({
            ...k, kararVerebilir: gozetimde.has(k.id), evidences: kanitlar.filter(e => e.kaynakId === k.id).map(e => ({ ...e, kararVerebilir: gozetimde.has(k.id) })),
        }));
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { acik, incelemede, geciken, tamamlanan } };
    }

    /** Aksiyon hakkında karar verebilen kişi için kaydı okur. */
    private async kararVerilecek(id: string, user: any) {
        const aksiyon = await this.prisma.findingAction.findFirst({
            where: { id, finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } }, include: { finding: { select: { code: true, status: true, dueDate: true } } },
        });
        if (!aksiyon) throw new NotFoundException('Aksiyon bulunamadı.');
        if (!yetkiliMi(user, 'AUDIT:FINDING_SUPERVISE') && !(await this.gozettikleri([id], user)).has(id)) throw new ForbiddenException('Aksiyon hakkında denetimin gözetim sorumlusu ya da müdür karar verebilir.');
        if (SONUCLANMIS.includes(aksiyon.finding.status)) throw new BadRequestException('Sonuçlanan bulgunun aksiyonu değiştirilemez.');
        return aksiyon;
    }

    /** Girilmiş aksiyonun gerekçeli düzeltilmesi. Bulgunun termininden sonrası için süre uzatma istenir. */
    async duzelt(id: string, dto: AksiyonDuzeltDto, user: any) {
        const aksiyon = await this.kararVerilecek(id, user);
        const data = aksiyonDuzeltmesi(aksiyon, dto);
        const { dueDate } = aksiyon.finding;
        if (dueDate && data.terminTarihi > dueDate && data.terminTarihi > aksiyon.terminTarihi) {
            throw new BadRequestException(`Aksiyonun termini bulgunun termin tarihinden (${tarihYaz(dueDate)}) sonra olamaz. Önce bulgunun süresi uzatılır.`);
        }
        const { count } = await this.prisma.findingAction.updateMany({ where: { id, durum: { notIn: AKSIYON_BITTI } }, data });
        if (!count) throw new ConflictException('Sonuçlanan aksiyon düzeltilemez. Önce yeniden açın.');
        await this.auditLogService.createLog({ action: 'Aksiyon düzeltildi', details: `"${dto.tanim}". Gerekçe: ${dto.gerekce}`, targetType: 'Finding', targetId: aksiyon.findingId });
        return { success: true };
    }

    /** Belge beklenmeden verilen karar: yerinde görülen aksiyon tamamlanır, gereği kalmayan kapatılır, yetersiz bulunan yeniden açılır. */
    async durumDegistir(id: string, { durum, aciklama }: AksiyonDurumuDto, user: any) {
        const aksiyon = await this.kararVerilecek(id, user);
        const tamam = durum === AKSIYON.TAMAMLANDI;
        if (tamam) {
            farkliKisiOlmali([aksiyon.olusturanId], user.id, 'Kendi bildirdiğiniz aksiyonu tamamlandı olarak işaretleyemezsiniz.');
            if (await this.bekleyenKanit(id)) throw new BadRequestException('Aksiyonun incelenmeyi bekleyen belgesi var. Önce belge hakkında karar verin.');
        }
        const { kosul, data, ad } = aksiyonKarari(durum);
        const { count } = await this.prisma.findingAction.updateMany({ where: { id, durum: kosul }, data });
        if (count === 0) throw new ConflictException('Aksiyon bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.auditLogService.createLog({
            action: ad, details: `"${aksiyon.aksiyonTanimi}". Açıklama: ${aciklama}`,
            targetType: 'Finding', targetId: aksiyon.findingId,
        });
        await (data.tamamlanmaTarihi ? this.dogrulamayaGecir(aksiyon.findingId) : this.takibeAl(aksiyon.findingId, `"${aksiyon.aksiyonTanimi}" aksiyonu yeniden açıldığı için bulgu takibe geri alındı.`));
        return { success: true };
    }

    /** Aksiyon belgesi hakkındaki kararı aksiyona ve bulguya yansıtır. */
    async kanitKarari(aksiyonId: string, kabul: boolean, kanitAdi: string) {
        const aksiyon = await this.prisma.findingAction.findUnique({ where: { id: aksiyonId }, include: { finding: { select: { status: true } } } });
        if (!aksiyon || SONUCLANMIS.includes(aksiyon.finding.status) || aksiyon.durum === AKSIYON.KAPATILDI) return;
        if (!kabul) {
            await this.prisma.findingAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.ACIK, tamamlanmaTarihi: null } });
            await this.takibeAl(aksiyon.findingId, `"${kanitAdi}" belgesi kabul edilmediği için bulgu takibe geri alındı.`);
        } else if (!(await this.bekleyenKanit(aksiyonId))) {
            // Karar bekleyen belge kalmadıysa aksiyon tamamlanır; önceden reddedilenler buna engel olmaz.
            await this.prisma.findingAction.update({ where: { id: aksiyonId }, data: { durum: AKSIYON.TAMAMLANDI, tamamlanmaTarihi: new Date() } });
            await this.dogrulamayaGecir(aksiyon.findingId);
        }
    }

    /** Kullanıcının gözetim sorumlusu olduğu denetimlerin aksiyonları */
    private async gozettikleri(idler: string[], user: any) {
        const satirlar = await this.prisma.findingAction.findMany({ where: { id: { in: idler }, finding: { audit: gozetimindeki(user) } }, select: { id: true } });
        return new Set(satirlar.map(s => s.id));
    }

    private bekleyenKanit(aksiyonId: string) {
        return this.prisma.evidence.count({ where: { kaynakTuru: 'AKSIYON', kaynakId: aksiyonId, dogrulandiMi: false, gecersizMi: false } });
    }

    private takibeAl(findingId: string, neden: string) {
        return this.workflow.kendiliginden(findingId, [BULGU.DOGRULAMADA], BULGU.TAKIPTE, neden);
    }

    /** Bütün aksiyonlar tamamlanınca bulgu doğrulamaya geçer; kapatma kararı bulgu ekranında ayrıca verilir. */
    private async dogrulamayaGecir(findingId: string) {
        const say = (durum: object) => this.prisma.findingAction.count({ where: { findingId, ...durum } });
        // Yapılmış aksiyonu olmayan bulguda doğrulanacak bir iş yoktur; takipte kalır.
        if ((await say(bitmemis())) || !(await say({ durum: AKSIYON.TAMAMLANDI }))) return;
        await this.workflow.kendiliginden(
            findingId, [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], BULGU.DOGRULAMADA, 'Bütün aksiyonlar tamamlandığı için bulgu doğrulamaya alındı.',
        );
    }
}
