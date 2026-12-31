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

const BEKLEYEN = ['BEKLEMEDE', 'INCELEMEDE'];
const KARAR_VAR = 'Bu itiraz için daha önce karar verilmiş.';

@Injectable()
export class ConciliationService {
    private readonly logger = new Logger(ConciliationService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private workflow: FindingWorkflowService,
    ) {}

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

    private async itiraz(id: string, user: any) {
        const itiraz = await this.prisma.findingObjection.findFirst({ where: { id, finding: { AND: [{ isDeleted: false }, gorulebilirBulgu(user)] } }, include: { finding: true } });
        if (!itiraz) throw new NotFoundException('İtiraz kaydı bulunamadı.');
        return itiraz;
    }

    async addAuditorOpinion(id: string, mufettisGorusu: string, user: any) {
        const { findingId } = await this.itiraz(id, user);
        const { count } = await this.prisma.findingObjection.updateMany({ where: { id, durum: { in: BEKLEYEN } }, data: { mufettisGorusu } });
        if (!count) throw new ConflictException(KARAR_VAR);
        await this.auditLogService.createLog({ action: 'İtiraza müfettiş görüşü yazıldı', details: mufettisGorusu, targetType: 'Finding', targetId: findingId });
        return { success: true };
    }

    /**
     * İtiraz haklıysa bulgunun tebliği geri alınır; bulgu düzeltilip yeniden tebliğ edilir ya da silinir.
     * Haklı değilse birim aksiyon planı girer. Riskin üstlenilmesi ayrı bir karardır ve üst yönetimin belgesini gerektirir.
     */
    async decideObjection(id: string, { durum, karar, kararGerekce }: { durum: 'KABUL_EDILDI' | 'REDDEDILDI'; karar: any; kararGerekce: string }) {
        const { finding, itirazEdenId } = await this.itiraz(id, karar);
        farkliKisiOlmali([itirazEdenId], karar.id, 'Kendi itirazınıza karar veremezsiniz.');
        farkliKisiOlmali([finding.createdById, finding.lastEditedById, finding.submittedById, finding.assignedUserId], karar.id,
            'Kendi hazırladığınız bulguya yapılan itiraza karar veremezsiniz.');
        const kabul = durum === 'KABUL_EDILDI', not = `Birimin itirazı kabul edildi. ${kararGerekce}`;
        if (kabul) await this.workflow.denetle(finding.id, 'TEBLIGI_GERI_AL', not, karar);

        const { count } = await this.prisma.findingObjection.updateMany({
            where: { id, durum: { in: BEKLEYEN } }, data: { durum, kararVerenId: karar.id, kararTarihi: new Date(), kararGerekce },
        });
        if (!count) throw new ConflictException(KARAR_VAR);
        // Tebliği geri alma, birime ve bulguyu hazırlayana kendi bildirimini gönderir.
        if (kabul) return this.workflow.yurut(finding.id, 'TEBLIGI_GERI_AL', not, karar);

        await this.workflow.kendiliginden(finding.id, [BULGU.BIRIM_YANITLADI], BULGU.TEBLIG_EDILDI,
            `Birimin itirazı reddedildi, birimden aksiyon planı bekleniyor. Gerekçe: ${kararGerekce}`, { yanitIadeGerekcesi: kararGerekce, yanitSonTarihi: yanitSonGunu() });
        await bildir(this.prisma, [itirazEdenId], {
            title: 'İtirazınız reddedildi', description: `${finding.code || finding.title}: ${kararGerekce} Aksiyon planınızı girin.`, type: 'warning', category: 'Bulgu', link: `/portal/TEFTIS/${finding.id}`,
        });
        return { success: true };
    }
}
