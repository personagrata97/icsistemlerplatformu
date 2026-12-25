import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { DENETIM } from './denetim-durumu';
import { SONUCLANMIS } from './finding-workflow';
import { bulguKanitlariniSil, denetimKanitlariniSil, kagitDosyalariniSil, kagitlariSil, kanitDosyalariniSil } from './finding-cleanup';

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

    async restoreAudit(id: string, user: any) {
        const kayit = await this.prisma.audit.findUnique({ where: { id } });
        if (!kayit?.isDeleted) throw new NotFoundException('Silinen kayıtlar arasında bulunamadı.');
        const durum = kayit.previousStatus || 'Planlandı';
        const result = await this.prisma.audit.update({
            where: { id },
            data: {
                isDeleted: false, deletedAt: null, deletedById: null, status: durum,
                previousStatus: null, deletionRequestedById: null, deletionReason: null, deletionComment: null,
            }
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Denetim Geri Yüklendi',
            details: `"${kayit.auditCode || kayit.title}" silinen kayıtlardan "${durum}" durumuna geri yüklendi.`,
            targetType: 'Audit',
            targetId: id
        });

        return result;
    }

    async restoreFinding(id: string, user: any) {
        const kayit = await this.prisma.finding.findUnique({ where: { id } });
        if (!kayit?.isDeleted) throw new NotFoundException('Silinen kayıtlar arasında bulunamadı.');
        const durum = kayit.previousStatus || 'Taslak';
        const result = await this.prisma.finding.update({
            where: { id },
            data: {
                isDeleted: false, deletedAt: null, deletedById: null, status: durum,
                previousStatus: null, deletionRequestedById: null, deletionReason: null, deletionComment: null,
            }
        });

        await this.auditLogService.createLog({
            user: user.displayName || user.username,
            action: 'Bulgu Geri Yüklendi',
            details: `"${kayit.code || kayit.title}" silinen kayıtlardan "${durum}" durumuna geri yüklendi.`,
            targetType: 'Finding',
            targetId: id
        });

        return result;
    }

    /** Tamamlanmış ya da sonuçlanmış bulgusu olan denetim, silinen kayıtlar boşaltılsa da korunur. */
    private kaliciSilinebilir(): Prisma.AuditWhereInput {
        return {
            status: { not: DENETIM.TAMAMLANDI },
            OR: [{ previousStatus: null }, { previousStatus: { not: DENETIM.TAMAMLANDI } }],
            findings: { none: { OR: [{ status: { in: SONUCLANMIS } }, { previousStatus: { in: SONUCLANMIS } }] } },
        };
    }

    async permanentDeleteAudit(id: string, user: any) {
        const audit = await this.prisma.audit.findUnique({ where: { id } });
        if (!audit) throw new NotFoundException('Denetim kaydı bulunamadı.');
        if (!audit.isDeleted) {
            throw new BadRequestException('Yalnızca çöp kutusuna taşınmış (isDeleted=true) denetimler kalıcı olarak silinebilir.');
        }
        const korunan = await this.prisma.audit.count({ where: { id, AND: [this.kaliciSilinebilir()] } }) === 0;
        if (korunan) throw new ForbiddenException('Tamamlanmış ya da sonuçlanmış bulgusu olan denetim kalıcı olarak silinemez.');
        const userName = user?.displayName || user?.username || 'Sistem';

        await this.auditLogService.createLog({
            user: userName,
            action: 'Denetim Kalıcı Silindi',
            details: `Denetim "${audit.auditCode || audit.title || id}" ve tüm ilişkili verileri (bulgular, çalışma kâğıtları, testler) kalıcı olarak silindi.`,
            targetType: 'Audit',
            targetId: id,
            changeData: JSON.stringify({ auditCode: audit.auditCode, title: audit.title, department: audit.department, status: audit.status })
        });

        let dosyalar: string[] = [], kagitlar: string[] = [];
        const silinen = await this.prisma.$transaction(async (tx) => {
            dosyalar = await denetimKanitlariniSil(tx, [id]);
            await tx.finding.deleteMany({ where: { auditId: id } });
            kagitlar = await kagitlariSil(tx, { auditId: id });
            return tx.audit.delete({ where: { id } });
        });
        await kanitDosyalariniSil(dosyalar);
        await kagitDosyalariniSil(kagitlar);
        return silinen;
    }

    async permanentDeleteFinding(id: string, user: any) {
        const finding = await this.prisma.finding.findUnique({ where: { id } });
        if (!finding) throw new NotFoundException('Bulgu kaydı bulunamadı.');
        if (!finding.isDeleted) {
            throw new BadRequestException('Yalnızca çöp kutusuna taşınmış (isDeleted=true) bulgular kalıcı olarak silinebilir.');
        }
        if (SONUCLANMIS.includes(finding.previousStatus || finding.status)) {
            throw new ForbiddenException('Sonuçlanmış bulgu kalıcı olarak silinemez.');
        }
        const userName = user?.displayName || user?.username || 'Sistem';

        await this.auditLogService.createLog({
            user: userName,
            action: 'Bulgu Kalıcı Silindi',
            details: `Bulgu "${finding.code || finding.title || id}" ve tüm ilişkili verileri (takipler, uzatma talepleri, mutabakat kayıtları) kalıcı olarak silindi.`,
            targetType: 'Finding',
            targetId: id,
            changeData: JSON.stringify({ code: finding.code, title: finding.title, risk: finding.risk, department: finding.department })
        });

        let dosyalar: string[] = [], kagitlar: string[] = [];
        const silinen = await this.prisma.$transaction(async (tx) => {
            dosyalar = await bulguKanitlariniSil(tx, [id]);
            await tx.extensionRequest.deleteMany({ where: { findingId: id } });
            await tx.auditConciliation.deleteMany({ where: { findingId: id } });
            await tx.conciliationMessage.deleteMany({ where: { findingId: id } });
            return tx.finding.delete({ where: { id } });
        });
        await kanitDosyalariniSil(dosyalar);
        await kagitDosyalariniSil(kagitlar);
        return silinen;
    }

    async emptyTrash(user: any) {
        const userName = user?.displayName || user?.username || user?.id || 'Sistem';

        const deletableFindings = await this.prisma.finding.findMany({
            where: { isDeleted: true, status: { notIn: SONUCLANMIS }, OR: [{ previousStatus: null }, { previousStatus: { notIn: SONUCLANMIS } }] },
            select: { id: true }
        });
        const deletableAudits = await this.prisma.audit.findMany({
            where: { isDeleted: true, AND: [this.kaliciSilinebilir()] },
            select: { id: true }
        });

        const findingIds = deletableFindings.map(f => f.id);
        const auditIds = deletableAudits.map(a => a.id);

        if (findingIds.length > 0 || auditIds.length > 0) {
            await this.auditLogService.createLog({
                user: userName,
                action: 'Çöp Kutusu Boşaltıldı',
                details: `Çöp kutusu boşaltıldı. Kalıcı olarak silinen: ${auditIds.length} denetim, ${findingIds.length} bulgu (mühürlü kayıtlar korundu).`,
                targetType: 'Audit',
                targetId: 'TRASH_EMPTY'
            });
        }

        let dosyalar: string[] = [], kagitlar: string[] = [];
        await this.prisma.$transaction(async (tx) => {
            if (findingIds.length > 0) {
                dosyalar = await bulguKanitlariniSil(tx, findingIds);
                await tx.extensionRequest.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.auditConciliation.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.conciliationMessage.deleteMany({ where: { findingId: { in: findingIds } } });
                await tx.finding.deleteMany({ where: { id: { in: findingIds } } });
            }
            if (auditIds.length > 0) {
                dosyalar.push(...await denetimKanitlariniSil(tx, auditIds));
                await tx.finding.deleteMany({ where: { auditId: { in: auditIds } } });
                kagitlar = await kagitlariSil(tx, { auditId: { in: auditIds } });
                await tx.audit.deleteMany({ where: { id: { in: auditIds } } });
            }
        });
        await kanitDosyalariniSil(dosyalar);
        await kagitDosyalariniSil(kagitlar);

        return { success: true, deletedAudits: auditIds.length, deletedFindings: findingIds.length };
    }
}
