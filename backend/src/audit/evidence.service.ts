import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Evidence, Prisma } from '@prisma/client';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import * as path from 'path';
import { gorulebilirBulgu, gorulebilirDenetim } from './audit-access.util';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../common/yuklenen-dosya';
import { BulguKanitiDto } from './dto/finding.dto';
import { FollowUpService } from './follow-up.service';
import { SAHA_DONEMI, SONUCA_ACIK } from './program/program-akisi';

/** Kanıt dosyası en fazla 10 MB olabilir. */
export const KANIT_YUKLEME = { limits: { fileSize: 10 * 1024 * 1024 } };
const KANIT_KLASORU = 'evidence';
const KANIT_UZANTILARI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.zip'];

@Injectable()
export class EvidenceService {
    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private followUpService: FollowUpService,
    ) {}

    /** Kanıt, bağlı olduğu bulguyu ya da denetimi görebilen kişiye açıktır. */
    private async gorulebilirKanit(id: string, user: any) {
        const kanit = await this.prisma.evidence.findUnique({ where: { id } });
        const gorunur = kanit && await this.kaynagiGorur(kanit.kaynakTuru, kanit.kaynakId, user);
        if (!gorunur) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        return kanit;
    }

    private async kaynagiGorur(tur: string, id: string, user: any): Promise<boolean> {
        const bulgu = gorulebilirBulgu(user);
        if (tur === 'BULGU') return (await this.prisma.finding.count({ where: { AND: [{ id, isDeleted: false }, bulgu] } })) > 0;
        if (tur === 'AKSIYON') return (await this.prisma.findingAction.count({ where: { id, finding: { AND: [{ isDeleted: false }, bulgu] } } })) > 0;
        if (tur === 'PROGRAM_ADIMI') return (await this.prisma.auditTest.count({ where: { id, program: { audit: gorulebilirDenetim(user) } } })) > 0;
        if (tur === 'CALISMA_KAGIDI') return (await this.prisma.auditWorkpaper.count({ where: { id, audit: gorulebilirDenetim(user) } })) > 0;
        return false;
    }

    async dosya(id: string, user: any): Promise<{ yol: string; ad: string }> {
        const kanit = await this.gorulebilirKanit(id, user);
        const yol = saklananDosya(KANIT_KLASORU, kanit.dosyaId);
        if (!yol) throw new NotFoundException('Kanıt dosyası bulunamadı.');
        const uzanti = path.extname(yol);
        return { yol, ad: kanit.ad.toLowerCase().endsWith(uzanti.toLowerCase()) ? kanit.ad : kanit.ad + uzanti };
    }

    async verifyEvidence(id: string, user: any) {
        const kanit = await this.gorulebilirKanit(id, user);
        farkliKisiOlmali([kanit.yukleyenId], user.id, 'Kendi yüklediğiniz kanıtı doğrulayamazsınız.');
        if (kanit.gecersizMi) throw new BadRequestException('Geçersiz kılınmış bir kanıt doğrulanamaz.');
        return this.karar(kanit, { dogrulandiMi: true, dogrulayanId: user.id, dogrulamaTarihi: new Date() }, { dogrulandiMi: false, gecersizMi: false }, null);
    }

    async invalidateEvidence(id: string, gerekce: string, user: any) {
        const kanit = await this.gorulebilirKanit(id, user);
        const metin = gerekce?.trim();
        if (!metin) throw new BadRequestException('Kanıtı geçersiz kılmak için bir gerekçe belirtilmelidir.');
        farkliKisiOlmali([kanit.yukleyenId], user.id, 'Kendi yüklediğiniz kanıtı geçersiz kılamazsınız.');
        return this.karar(kanit, { gecersizMi: true, gecersizlikGerekcesi: metin, dogrulandiMi: false }, { gecersizMi: false }, metin);
    }

    /** Kararı bir kez yazar, bulgunun geçmişine işler, aksiyona yansıtır; kabul edilmeyen belgeyi yükleyene bildirir. */
    private async karar(kanit: Evidence, data: Prisma.EvidenceUncheckedUpdateManyInput, beklenen: Prisma.EvidenceWhereInput, gerekce: string | null) {
        const { count } = await this.prisma.evidence.updateMany({ where: { id: kanit.id, ...beklenen }, data });
        if (count === 0) throw new ConflictException('Bu kanıt hakkında daha önce karar verilmiş. Sayfayı yenileyin.');

        const bulgu = await this.bulgusu(kanit);
        await this.auditLogService.createLog({
            action: gerekce ? 'Kanıt geçersiz kılındı' : 'Kanıt doğrulandı',
            details: `"${kanit.ad}" kanıtı ${gerekce ? `geçersiz kılındı. Gerekçe: ${gerekce}` : 'doğrulandı.'}`,
            targetType: bulgu ? 'Finding' : 'Evidence', targetId: bulgu?.id ?? kanit.id,
        });
        if (kanit.kaynakTuru === 'AKSIYON') await this.followUpService.kanitKarari(kanit.kaynakId, !gerekce, kanit.ad);
        if (gerekce && bulgu) {
            const yukleyen = await this.prisma.user.findUnique({ where: { id: kanit.yukleyenId }, select: { department: true } });
            const birimden = kanit.kaynakTuru === 'AKSIYON' || (bulgu.notificationDate !== null && yukleyen?.department === bulgu.department);
            await this.prisma.notification.create({
                data: {
                    userId: kanit.yukleyenId, title: 'Belgeniz Kabul Edilmedi', description: `${bulgu.code || bulgu.title}: "${kanit.ad}". Gerekçe: ${gerekce}`,
                    type: 'warning', category: 'Bulgu', module: 'audit', link: birimden ? `/portal/TEFTIS/${bulgu.id}` : `/audit/findings/${bulgu.id}`,
                },
            });
        }
        return { success: true };
    }

    private async bulgusu(kanit: Evidence) {
        const id = kanit.kaynakTuru === 'BULGU' ? kanit.kaynakId
            : kanit.kaynakTuru === 'AKSIYON' ? (await this.prisma.findingAction.findUnique({ where: { id: kanit.kaynakId } }))?.findingId : null;
        return id ? this.prisma.finding.findUnique({ where: { id } }) : null;
    }

    /** Kaydın kanıtları; görünürlüğü çağıran denetler. */
    kaynaginKanitlari(kaynakTuru: string, kaynakIdler: string[]) {
        const kisi = { select: { id: true, displayName: true, title: true } };
        return this.prisma.evidence.findMany({
            where: { kaynakTuru, kaynakId: { in: kaynakIdler } }, include: { yukleyen: kisi, dogrulayan: kisi }, orderBy: { createdAt: 'desc' },
        });
    }

    /** Dosyayı saklar ve kanıt kaydını açar; kaydın çalışmaya açık olduğunu çağıran denetler. */
    async ekle(kaynakTuru: string, kaynakId: string, dosya: Express.Multer.File | undefined, bilgi: BulguKanitiDto, user: any) {
        const saklanan = dosyayiSakla(dosya, KANIT_KLASORU, KANIT_UZANTILARI);
        try {
            return await this.prisma.evidence.create({
                data: {
                    kaynakTuru, kaynakId, dosyaId: saklanan.dosya, ad: bilgi.ad?.trim() || saklanan.ad, aciklama: bilgi.aciklama?.trim() || null,
                    kanitTuru: bilgi.kanitTuru || 'Belge', eldeEdilmeYontemi: bilgi.eldeEdilmeYontemi?.trim() || null, kaynagi: bilgi.kaynagi?.trim() || null, yukleyenId: user.id,
                },
            });
        } catch (hata) {
            saklananDosyayiSil(KANIT_KLASORU, saklanan.dosya);
            throw hata;
        }
    }

    /** Yanlış yüklenen test adımı kanıtını, hakkında karar verilmeden ve adım onaya gitmeden yükleyen kişi silebilir. */
    async sil(id: string, user: any) {
        const kanit = await this.gorulebilirKanit(id, user);
        const adim = kanit.kaynakTuru === 'PROGRAM_ADIMI'
            ? await this.prisma.auditTest.findUnique({ where: { id: kanit.kaynakId }, include: { program: { include: { audit: { select: { id: true, status: true } } } } } }) : null;
        if (!adim || !SONUCA_ACIK.includes(adim.status) || !SAHA_DONEMI.includes(adim.program.audit.status)) throw new BadRequestException('Bu kanıt silinemez.');
        if (kanit.yukleyenId !== user.id) throw new BadRequestException('Kanıtı yalnızca yükleyen kişi silebilir.');
        const { count } = await this.prisma.evidence.deleteMany({ where: { id, dogrulandiMi: false, gecersizMi: false } });
        if (count === 0) throw new ConflictException('Hakkında karar verilmiş kanıt silinemez.');
        saklananDosyayiSil(KANIT_KLASORU, kanit.dosyaId);
        await this.auditLogService.createLog({ action: 'Kanıt silindi', details: `"${adim.title}" adımından "${kanit.ad}" silindi.`, targetType: 'Audit', targetId: adim.program.audit.id });
        return { success: true };
    }

    async getEvidenceChain(bulguId: string, user: any) {
        const finding = await this.prisma.finding.findFirst({
            where: { AND: [{ id: bulguId, isDeleted: false }, gorulebilirBulgu(user)] }, include: { findingActions: { select: { id: true, aksiyonTanimi: true } } },
        });
        if (!finding) throw new NotFoundException('Bulgu bulunamadı.');
        const [directEvidences, aksiyon, programStepEvidences] = await Promise.all([
            this.kaynaginKanitlari('BULGU', [bulguId]),
            this.kaynaginKanitlari('AKSIYON', finding.findingActions.map(a => a.id)),
            finding.auditTestId ? this.kaynaginKanitlari('PROGRAM_ADIMI', [finding.auditTestId]) : [],
        ]);
        const actionEvidences = aksiyon.map(k => ({ ...k, aksiyon: finding.findingActions.find(a => a.id === k.kaynakId)?.aksiyonTanimi }));
        return {
            findingId: bulguId, findingTitle: finding.title, findingCode: finding.code || finding.id, directEvidences, actionEvidences, programStepEvidences,
            totalCount: directEvidences.length + actionEvidences.length + programStepEvidences.length,
        };
    }
}
