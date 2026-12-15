import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from './audit-log.service';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class AuditTrashService {
    private readonly logger = new Logger(AuditTrashService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService
    ) { }

    async getDeletedAudits(params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { isDeleted: true };
        const [items, total] = await Promise.all([
            this.prisma.audit.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { deletedAt: 'desc' }
            }),
            this.prisma.audit.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getDeletedFindings(params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { isDeleted: true };
        const [items, total] = await Promise.all([
            this.prisma.finding.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { deletedAt: 'desc' }
            }),
            this.prisma.finding.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async restoreAudit(id: string) {
        const audit = await this.prisma.audit.findUnique({ where: { id } });
        const result = await this.prisma.audit.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null, deletedById: null, status: 'Devam Ediyor' }
        });

        await this.auditLogService.createLog({
            user: 'Sistem',
            action: 'Denetim Geri Yüklendi',
            details: `Denetim "${audit?.auditCode || audit?.title || id}" çöp kutusundan geri yüklendi.`,
            targetType: 'Audit',
            targetId: id
        });

        return result;
    }

    async restoreFinding(id: string) {
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        const result = await this.prisma.finding.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null, deletedById: null, status: 'Açık' }
        });

        await this.auditLogService.createLog({
            user: 'Sistem',
            action: 'Bulgu Geri Yüklendi',
            details: `Bulgu "${finding?.code || finding?.title || id}" çöp kutusundan geri yüklendi.`,
            targetType: 'Finding',
            targetId: id
        });

        return result;
    }

    async permanentDeleteAudit(id: string, user: any) {
        const audit = await this.prisma.audit.findUnique({ where: { id } });
        if (!audit) throw new NotFoundException('Denetim kaydı bulunamadı.');
        if (!audit.isDeleted) {
            throw new BadRequestException('Yalnızca çöp kutusuna taşınmış (isDeleted=true) denetimler kalıcı olarak silinebilir.');
        }
        if (['Tamamlandı', 'Raporlandı', 'Mühürlendi', 'Kapatıldı'].includes(audit.status || '')) {
            throw new ForbiddenException('Mühürlenmiş veya tamamlanmış denetim kayıtları mevzuat gereği kalıcı olarak silinemez.');
        }
        const userName = user?.displayName || user?.username || 'Sistem';

        await this.auditLogService.createLog({
            user: userName,
            action: 'Denetim Kalıcı Silindi',
            details: `Denetim "${audit.auditCode || audit.title || id}" ve tüm ilişkili verileri (bulgular, çalışma kâğıtları, testler) kalıcı olarak silindi. GERİ ALINAMAZ.`,
            targetType: 'Audit',
            targetId: id,
            changeData: JSON.stringify({ auditCode: audit.auditCode, title: audit.title, department: audit.department, status: audit.status })
        });

        return this.prisma.$transaction(async (tx) => {
            await tx.finding.deleteMany({ where: { auditId: id } });
            await tx.auditWorkpaper.deleteMany({ where: { auditId: id } });
            await tx.auditTest.deleteMany({ where: { auditId: id } });
            return tx.audit.delete({ where: { id } });
        });
    }

    async permanentDeleteFinding(id: string, user: any) {
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu kaydı bulunamadı.');
        if (!finding.isDeleted) {
            throw new BadRequestException('Yalnızca çöp kutusuna taşınmış (isDeleted=true) bulgular kalıcı olarak silinebilir.');
        }
        if (['Tamamlandı', 'Kapalı', 'Kapatıldı', 'Mühürlendi', 'Raporlandı'].includes(finding.status || '')) {
            throw new ForbiddenException('Kapatılmış veya mühürlenmiş bulgu kayıtları mevzuat gereği kalıcı olarak silinemez.');
        }
        const userName = user?.displayName || user?.username || 'Sistem';

        await this.auditLogService.createLog({
            user: userName,
            action: 'Bulgu Kalıcı Silindi',
            details: `Bulgu "${finding.code || finding.title || id}" ve tüm ilişkili verileri (takipler, uzatma talepleri, mutabakat kayıtları) kalıcı olarak silindi. GERİ ALINAMAZ.`,
            targetType: 'Finding',
            targetId: id,
            changeData: JSON.stringify({ code: finding.code, title: finding.title, risk: finding.risk, department: finding.department })
        });

        return this.prisma.$transaction(async (tx) => {
            await tx.auditFollowUp.deleteMany({ where: { findingId: id } });
            await tx.extensionRequest.deleteMany({ where: { findingId: id } });
            await tx.auditConciliation.deleteMany({ where: { findingId: id } });
            await tx.conciliationMessage.deleteMany({ where: { findingId: id } });
            return tx.finding.delete({ where: { id } });
        });
    }

    async emptyTrash(user: any) {
        const userName = user?.displayName || user?.username || user?.id || 'Sistem';
        const sealedAuditStatuses = ['Tamamlandı', 'Raporlandı', 'Mühürlendi', 'Kapatıldı'];
        const sealedFindingStatuses = ['Tamamlandı', 'Kapalı', 'Kapatıldı', 'Mühürlendi', 'Raporlandı'];

        const deletableFindings = await this.prisma.finding.findMany({
            where: { isDeleted: true, status: { notIn: sealedFindingStatuses } },
            select: { id: true }
        });
        const deletableAudits = await this.prisma.audit.findMany({
            where: { isDeleted: true, status: { notIn: sealedAuditStatuses } },
            select: { id: true }
        });

        const findingIds = deletableFindings.map(f => f.id);
        const auditIds = deletableAudits.map(a => a.id);

        if (findingIds.length > 0 || auditIds.length > 0) {
            await this.auditLogService.createLog({
                user: userName,
                action: 'Çöp Kutusu Boşaltıldı',
                details: `Çöp kutusu boşaltıldı. Kalıcı olarak silinen: ${auditIds.length} denetim, ${findingIds.length} bulgu (mühürlü kayıtlar korundu). GERİ ALINAMAZ.`,
                targetType: 'System',
                targetId: 'TRASH_EMPTY'
            });
        }

        await this.prisma.$transaction(async (tx) => {
            if (findingIds.length > 0) {
                await tx.auditFollowUp.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.extensionRequest.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.auditConciliation.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.conciliationMessage.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.finding.deleteMany({ where: { id: { in: findingIds } } });
            }
            if (auditIds.length > 0) {
                await tx.finding.deleteMany({ where: { auditId: { in: auditIds } } });
                await tx.auditWorkpaper.deleteMany({ where: { auditId: { in: auditIds } } });
                await tx.auditTest.deleteMany({ where: { auditId: { in: auditIds } } });
                await tx.audit.deleteMany({ where: { id: { in: auditIds } } });
            }
        });

        return { success: true, deletedAudits: auditIds.length, deletedFindings: findingIds.length };
    }
}
