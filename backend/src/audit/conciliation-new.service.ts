import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { FindingWorkflowService } from './finding-workflow.service';
import { yanitSonGunu } from './bulgu-suresi';
import { BULGU } from './finding-workflow';
import { farkliKisiOlmali } from '../common/four-eyes.util';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { gorulebilirBulgu } from './audit-access.util';
import { bildir } from '../common/notification/bildir';

@Injectable()
export class ConciliationService {
    private readonly logger = new Logger(ConciliationService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private workflow: FindingWorkflowService,
    ) {}

    // ─── İtiraz Listeleme ───────────────────────────────────────────────
    async getObjectionsByFinding(findingId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { findingId };
        const [items, total] = await Promise.all([
            this.prisma.findingObjection.findMany({
                where,
                skip,
                take,
                include: {
                    itirazEden: { select: { id: true, displayName: true, title: true, department: true } },
                    kararVeren: { select: { id: true, displayName: true, title: true } },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { itirazTarihi: 'desc' },
            }),
            this.prisma.findingObjection.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // Tüm itirazları listele (uzlaşma dashboard)
    async getAllObjections(filters?: PaginationParams & { durum?: string; findingId?: string }, user?: any) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(filters);
        const where: any = {};
        if (filters?.durum) where.durum = filters.durum;
        if (filters?.findingId) where.findingId = filters.findingId;

        if (user) where.finding = gorulebilirBulgu(user);

        const [items, total] = await Promise.all([
            this.prisma.findingObjection.findMany({
                where,
                skip,
                take,
                include: {
                    finding: {
                        select: { id: true, code: true, title: true, risk: true, status: true, auditId: true, department: true },
                    },
                    itirazEden: { select: { id: true, displayName: true, title: true, department: true } },
                    kararVeren: { select: { id: true, displayName: true, title: true } },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { itirazTarihi: 'desc' },
            }),
            this.prisma.findingObjection.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // ─── Müfettiş Görüşü Ekleme ────────────────────────────────────────
    async addAuditorOpinion(objectionId: string, mufettisGorusu: string, user: any) {
        const objection = await this.prisma.findingObjection.findFirst({ where: { id: objectionId, finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } } });
        if (!objection) throw new NotFoundException('İtiraz kaydı bulunamadı');

        const updated = await this.prisma.findingObjection.update({
            where: { id: objectionId },
            data: { mufettisGorusu },
        });

        await this.auditLogService.createLog({
            action: 'İtiraz Müfettiş Görüşü Eklendi',
            details: `Birimin itirazına müfettiş görüşü yazıldı: ${mufettisGorusu}`,
            targetType: 'Finding',
            targetId: objection.findingId,
        });

        return updated;
    }

    // ─── İtiraz Kararı ─────────────────────────────────────────────────
    async decideObjection(objectionId: string, data: {
        durum: 'KABUL_EDILDI' | 'REDDEDILDI';
        karar: any;
        kararGerekce: string;
    }) {
        const objection = await this.prisma.findingObjection.findUnique({
            where: { id: objectionId },
            include: { finding: true },
        });
        if (!objection) throw new NotFoundException('İtiraz kaydı bulunamadı.');
        if (!['KABUL_EDILDI', 'REDDEDILDI'].includes(data.durum)) throw new BadRequestException('Geçersiz itiraz kararı.');
        const gerekce = data.kararGerekce?.trim();
        if (!gerekce) throw new BadRequestException('Karar gerekçesi zorunludur.');
        const { finding } = objection;
        farkliKisiOlmali([objection.itirazEdenId], data.karar.id, 'Kendi itirazınıza karar veremezsiniz.');
        farkliKisiOlmali([finding.createdById, finding.lastEditedById, finding.submittedById, finding.assignedUserId], data.karar.id,
            'Kendi hazırladığınız bulguya yapılan itiraza karar veremezsiniz.');

        const { count } = await this.prisma.findingObjection.updateMany({
            where: { id: objectionId, durum: { in: ['BEKLEMEDE', 'INCELEMEDE'] } },
            data: { durum: data.durum, kararVerenId: data.karar.id, kararTarihi: new Date(), kararGerekce: gerekce },
        });
        if (count === 0) throw new ConflictException('Bu itiraz daha önce karara bağlanmış.');

        const kabul = data.durum === 'KABUL_EDILDI';
        const kisi = data.karar.displayName || data.karar.username;
        await this.workflow.kendiliginden(
            finding.id, [BULGU.BIRIM_YANITLADI], kabul ? BULGU.RISK_KABUL : BULGU.REVIZYON,
            kabul ? `Birimin itirazı kabul edildi, bulgu risk kabulüyle sonuçlandı. Gerekçe: ${gerekce}`
                : `Birimin itirazı reddedildi, birimden aksiyon planı bekleniyor. Gerekçe: ${gerekce}`,
            kabul ? { isRiskAccepted: true, riskAcceptanceJustification: gerekce, riskAcceptedBy: kisi, riskAcceptedAt: new Date() } : { yanitIadeGerekcesi: gerekce, yanitSonTarihi: yanitSonGunu() },
        );
        await bildir(this.prisma, [objection.itirazEdenId], {
            title: kabul ? 'İtirazınız kabul edildi' : 'İtirazınız reddedildi', description: `${finding.code || finding.title}: ${gerekce}`,
            type: kabul ? 'success' : 'warning', category: 'Bulgu', link: `/portal/TEFTIS/${finding.id}`,
        });
        return this.prisma.findingObjection.findUnique({ where: { id: objectionId } });
    }
}
