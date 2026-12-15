import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { computeAuditLogHash } from '../common/audit-log-chain.util';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

const ALLOWED_LOG_SORT_FIELDS = new Set(['date', 'action', 'user', 'targetType', 'id']);

@Injectable()
export class AuditLogService {
    private readonly logger = new Logger(AuditLogService.name);

    constructor(private prisma: PrismaService) { }

    async getLogs(params?: PaginationParams & { user?: string; category?: string; action?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where: any = {};
        if (params?.user) where.user = { contains: params.user, mode: 'insensitive' };
        if (params?.category) where.targetType = params.category;
        if (params?.action) where.action = params.action;

        const safeSortBy = sortBy && ALLOWED_LOG_SORT_FIELDS.has(sortBy) ? sortBy : undefined;
        const safeSortDir = sortDir === 'asc' ? 'asc' : 'desc';

        const [logs, total] = await Promise.all([
            this.prisma.auditLog.findMany({
                where,
                skip,
                take,
                orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { date: 'desc' }
            }),
            this.prisma.auditLog.count({ where })
        ]);

        const candidateUserIds = Array.from(new Set(logs.map(l => l.user).filter(Boolean)));
        const users = candidateUserIds.length > 0
            ? await this.prisma.user.findMany({
                where: { id: { in: candidateUserIds } },
                select: { id: true, displayName: true, username: true }
            })
            : [];
        const userMap = new Map(users.map(u => [u.id, u.displayName || u.username]));
        
        const items = logs.map(log => ({
            ...log,
            user: userMap.get(log.user) || log.user,
            date: log.date ? log.date.toISOString() : null
        }));

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getNotifications(params?: PaginationParams) {
        const { page, pageSize, skip, take } = parsePaginationParams(params);
        try {
            const [logs, total] = await Promise.all([
                this.prisma.auditLog.findMany({
                    orderBy: { date: 'desc' },
                    skip,
                    take
                }),
                this.prisma.auditLog.count()
            ]);

            const categoryMap: { [key: string]: string } = {
                'STAFF': 'PERSONEL',
                'AUTH': 'GİRİŞ',
                'AUDIT': 'DENETİM',
                'GENERAL': 'GENEL',
                'FINDING': 'BULGU',
                'REPORT': 'RAPOR',
                'ETHICS': 'ETİK',
                'SYSTEM': 'SİSTEM'
            };

            const actionMap: { [key: string]: string } = {
                'ETHICS_VIEWED': 'Etik Bildirim İncelendi',
                'LOGIN_SUCCESS': 'Sisteme Giriş Başarılı',
                'LOGIN_FAILURE': 'Hatalı Giriş Denemesi',
                'STAFF_CREATED': 'Yeni Personel Eklendi',
                'STAFF_UPDATED': 'Personel Güncellendi',
                'STAFF_DELETED': 'Personel Silindi',
                'AUDIT_CREATED': 'Yeni Denetim Başlatıldı',
                'AUDIT_UPDATED': 'Denetim Güncellendi'
            };

            const items = logs.map(log => ({
                id: log.id.toString(),
                title: actionMap[log.action || ''] || log.action || 'Sistem Aksiyonu',
                description: log.details || `${log.user} tarafından ${categoryMap[log.targetType?.toUpperCase()] || log.targetType} üzerinde işlem yapıldı.`,
                type: (log.action?.includes('SİL') || log.action?.includes('DELETE') || log.action?.includes('FAILURE')) ? 'warning' : 
                      (log.action?.includes('GÜNCELLE') || log.action?.includes('UPDATE') || log.action?.includes('VIEWED')) ? 'info' : 'success',
                time: log.date,
                date: log.date ? log.date.toISOString().split('T')[0] : '',
                isRead: false,
                category: categoryMap[log.targetType?.toUpperCase()] || log.targetType || 'GENEL'
            }));

            return buildPaginatedResponse(items, total, page, pageSize);
        } catch (e) {
            this.logger.error('Bildirimler alınamadı', e);
            return buildPaginatedResponse([], 0, page, pageSize);
        }
    }

    /**
     * Immutable Audit Log: Zincirleme SHA-256 hash ile değiştirme tespiti.
     * Hash hesaplama PrismaService WORM middleware tarafından otomatik yapılır.
     * Bu metot sadece log verisini hazırlar ve veritabanına kaydeder.
     */
    async createLog(data: any) {
        try {
            let resolvedAuditId = data.auditId;

            // Güçlü Merkeziyetçilik: Eğer auditId verilmemişse, target ilişkisinden bul
            if (!resolvedAuditId && data.targetId && data.targetType) {
                const entityId = String(data.targetId);
                if (data.targetType === 'Audit') {
                    resolvedAuditId = entityId;
                } else if (data.targetType === 'Finding') {
                    const res = await this.prisma.finding.findUnique({ where: { id: entityId }, select: { auditId: true } });
                    if (res) resolvedAuditId = res.auditId;
                } else if (data.targetType === 'Timesheet') {
                    const res = await this.prisma.auditTimesheet.findUnique({ where: { id: entityId }, select: { auditId: true } });
                    if (res) resolvedAuditId = res.auditId;
                } else if (data.targetType === 'Workpaper' || data.targetType === 'File') {
                    const res = await this.prisma.auditWorkpaper.findUnique({ where: { id: entityId }, select: { auditId: true } });
                    if (res) resolvedAuditId = res.auditId;
                } else if (data.targetType === 'Risk') {
                    // Risk doğrudan bir denetime bağlı olmayabilir (Process'e bağlıdır)
                    resolvedAuditId = null;
                }
            }

            const logData = {
                user: data.user || 'System',
                action: data.action,
                details: data.details,
                targetType: data.targetType || 'General',
                targetId: data.targetId,
                auditId: resolvedAuditId,
                changeData: typeof data.changeData === 'object' ? JSON.stringify(data.changeData) : data.changeData,
                ipAddress: data.ipAddress
            };

            // Hash hesaplama PrismaService WORM middleware'ine bırakılır (tek merkezi nokta)
            return await this.prisma.auditLog.create({
                data: logData
            });
        } catch (error) {
            this.logger.error('Failed to create log:', error);
            return null;
        }
    }

    /**
     * Log bütünlük doğrulaması: Zincirleme hash'ler tutarlı mı kontrol eder.
     * Herhangi bir log değiştirilmişse, sonraki tüm hash'ler bozulur.
     * 
     * ÖNEMLI: Hash formülü PrismaService WORM middleware ile BİREBİR AYNI olmalıdır:
     *   hashInput = previousHash + JSON.stringify(logData)
     */
    async verifyLogIntegrity(): Promise<{ valid: boolean; brokenAt?: string; brokenCount: number; totalChecked: number; skippedLegacy: number }> {
        const logs = await this.prisma.auditLog.findMany({
            orderBy: { id: 'asc' },
        });

        let previousHash = '0';
        let totalChecked = 0;
        let skippedLegacy = 0;
        let brokenCount = 0;
        let brokenAt: string | undefined;

        for (const log of logs) {
            if (!log.hash || log.hash === '0') {
                skippedLegacy++;
                continue;
            }

            const prevInvalid = !log.previousHash || log.previousHash !== previousHash;
            const expectedHash = computeAuditLogHash(previousHash, log);
            const contentInvalid = expectedHash !== log.hash;

            if (prevInvalid || contentInvalid) {
                brokenCount++;
                if (!brokenAt) {
                    brokenAt = log.id;
                    this.logger.error(`Log bütünlüğü bozuk: ID ${log.id} (${prevInvalid ? 'previousHash kopuk' : 'içerik hash uyuşmazlığı'}).`);
                }
            }

            previousHash = log.hash;
            totalChecked++;
        }

        if (brokenCount === 0) {
            this.logger.log(`Log bütünlük doğrulaması tamamlandı: ${totalChecked} kayıt kontrol edildi, ${skippedLegacy} eski kayıt atlandı.`);
        }
        return { valid: brokenCount === 0, brokenAt, brokenCount, totalChecked, skippedLegacy };
    }

    /**
     * Kırılmış log zincirini onarır.
     * Tüm logların hash'lerini sıfırdan yeniden hesaplar ve günceller.
     * WORM middleware ile BİREBİR AYNI formül kullanılır.
     */
    async repairLogChain(actor?: string): Promise<{ repaired: number; total: number }> {
        const logs = await this.prisma.auditLog.findMany({
            orderBy: { id: 'asc' },
        });

        let previousHash = '0';
        let repaired = 0;

        for (const log of logs) {
            const calculatedHash = computeAuditLogHash(previousHash, log);

            if (log.hash !== calculatedHash || log.previousHash !== previousHash) {
                await this.prisma.auditLog.update({
                    where: { id: log.id },
                    data: {
                        hash: calculatedHash,
                        previousHash: previousHash
                    }
                });
                repaired++;
            }

            previousHash = calculatedHash;
        }

        const actorLabel = actor || 'Sistem Yöneticisi';
        this.logger.warn(`[WORM_CHAIN_REPAIR] Log zinciri onarıldı (${actorLabel}): ${repaired}/${logs.length} kayıt yeniden hesaplandı.`);
        if (repaired > 0) {
            await this.createLog({
                user: actorLabel,
                action: 'WORM_ZINCIR_ONARIMI',
                details: `Denetim izi hash zinciri yönetici onayıyla yeniden doğrulandı/onarıldı (${repaired}/${logs.length} kayıt).`,
                targetType: 'AuditLog',
                targetId: 'CHAIN_REPAIR'
            });
        }
        return { repaired, total: logs.length };
    }
    async getAuditHistory(auditId: string) {
        return this.prisma.auditLog.findMany({
            where: {
                OR: [
                    { auditId: auditId },
                    { targetType: 'Audit', targetId: auditId }
                ]
            },
            orderBy: {
                date: 'desc'
            }
        });
    }
}
