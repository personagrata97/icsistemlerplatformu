import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { farkliKisiOlmali } from '../common/four-eyes.util';
import { buildPaginatedResponse, parsePaginationParams } from '../common/pagination.util';
import { gorulebilirBulgu } from './audit-access.util';
import { AKSIYON, AKSIYON_BITTI, bitmemis, gecikmis, yaklasan } from './finding-action';
import { BULGU, SONUCLANMIS } from './finding-workflow';
import { FindingWorkflowService } from './finding-workflow.service';
import { AksiyonDurumuDto, AksiyonListesiDto } from './dto/follow-up.dto';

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
        const durumlar = (filtre.durum ?? '').split(',').filter(Boolean);
        const kosullar = durumlar.map((d): Prisma.FindingActionWhereInput => (d === 'GECIKMIS' ? gecikmis() : d === 'YAKLASAN' ? yaklasan() : { durum: d }));
        const ara = filtre.ara?.trim();
        const where: Prisma.FindingActionWhereInput = {
            AND: [
                gorunur,
                ...(kosullar.length ? [{ OR: kosullar }] : []),
                ...(ara ? [{
                    OR: [
                        { aksiyonTanimi: { contains: ara } }, { sorumlu: { contains: ara } },
                        { finding: { OR: [{ code: { contains: ara } }, { title: { contains: ara } }, { department: { contains: ara } }] } },
                    ],
                }] : []),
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
        const items = kayitlar.map(k => ({ ...k, evidences: kanitlar.filter(e => e.kaynakId === k.id) }));
        return { ...buildPaginatedResponse(items, total, page, pageSize), ozet: { acik, incelemede, geciken, tamamlanan } };
    }

    /** Belge beklenmeden verilen karar: yerinde görülen aksiyon tamamlanır, yetersiz bulunan yeniden açılır. */
    async durumDegistir(id: string, { durum, aciklama }: AksiyonDurumuDto, user: any) {
        const aksiyon = await this.prisma.findingAction.findFirst({
            where: { id, finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } }, include: { finding: { select: { code: true, status: true } } },
        });
        if (!aksiyon) throw new NotFoundException('Aksiyon bulunamadı.');
        if (SONUCLANMIS.includes(aksiyon.finding.status)) throw new BadRequestException('Sonuçlanan bulgunun aksiyonu değiştirilemez.');
        const tamam = durum === AKSIYON.TAMAMLANDI;
        if (tamam) {
            farkliKisiOlmali([aksiyon.olusturanId], user.id, 'Kendi bildirdiğiniz aksiyonu tamamlandı olarak işaretleyemezsiniz.');
            if (await this.bekleyenKanit(id)) throw new BadRequestException('Aksiyonun incelenmeyi bekleyen belgesi var. Önce belge hakkında karar verin.');
        }
        const { count } = await this.prisma.findingAction.updateMany({
            where: { id, durum: tamam ? { notIn: AKSIYON_BITTI } : AKSIYON.TAMAMLANDI }, data: { durum, tamamlanmaTarihi: tamam ? new Date() : null },
        });
        if (count === 0) throw new ConflictException('Aksiyon bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        await this.auditLogService.createLog({
            action: tamam ? 'Aksiyon tamamlandı' : 'Aksiyon yeniden açıldı',
            details: `"${aksiyon.aksiyonTanimi}" aksiyonu ${tamam ? 'tamamlandı' : 'yeniden açıldı'}. Açıklama: ${aciklama}`,
            targetType: 'Finding', targetId: aksiyon.findingId,
        });
        await (tamam ? this.dogrulamayaGecir(aksiyon.findingId) : this.takibeAl(aksiyon.findingId, `"${aksiyon.aksiyonTanimi}" aksiyonu yeniden açıldığı için bulgu takibe geri alındı.`));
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

    private bekleyenKanit(aksiyonId: string) {
        return this.prisma.evidence.count({ where: { kaynakTuru: 'AKSIYON', kaynakId: aksiyonId, dogrulandiMi: false, gecersizMi: false } });
    }

    private takibeAl(findingId: string, neden: string) {
        return this.workflow.kendiliginden(findingId, [BULGU.DOGRULAMADA], BULGU.TAKIPTE, neden);
    }

    /** Bütün aksiyonlar tamamlanınca bulgu doğrulamaya geçer; kapatma kararı bulgu ekranında ayrıca verilir. */
    private async dogrulamayaGecir(findingId: string) {
        if (await this.prisma.findingAction.count({ where: { findingId, ...bitmemis() } })) return;
        await this.workflow.kendiliginden(
            findingId, [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS], BULGU.DOGRULAMADA, 'Bütün aksiyonlar tamamlandığı için bulgu doğrulamaya alındı.',
        );
    }
}
