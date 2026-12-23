import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { Prisma } from '@prisma/client';
import { AuditLogService } from './audit-log.service';
import { BeyanGuncelleDto, BeyanInceleDto, BeyanOlusturDto } from './dto/independence.dto';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { SAHA_ROLLERI, yillikBeyanGerekliMi } from '../auth/guards/independence.guard';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class IndependenceService {
    private readonly logger = new Logger(IndependenceService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService
    ) { }

    // Get all declarations (for admin)
    async getAll(filters?: PaginationParams & { status?: string; year?: number; userId?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(filters);
        const where: Prisma.IndependenceDeclarationWhereInput = {};
        if (filters?.status) where.status = filters.status;
        if (filters?.year) where.year = filters.year;
        if (filters?.userId) where.userId = filters.userId;

        const [items, total] = await Promise.all([
            this.prisma.independenceDeclaration.findMany({
                where,
                skip,
                take,
                include: {
                    user: {
                        select: {
                            id: true,
                            displayName: true,
                            email: true,
                            title: true,
                            department: true,
                        },
                    },
                    audit: {
                        select: {
                            id: true,
                            title: true,
                            auditCode: true,
                        },
                    },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' },
            }),
            this.prisma.independenceDeclaration.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // Get declarations for current user
    async getMyDeclarations(userId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { userId };
        const [items, total] = await Promise.all([
            this.prisma.independenceDeclaration.findMany({
                where,
                skip,
                take,
                include: {
                    audit: {
                        select: {
                            id: true,
                            title: true,
                            auditCode: true,
                        },
                    },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'desc' },
            }),
            this.prisma.independenceDeclaration.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    // Get pending declarations (for admin review)
    async getPending(params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { status: { in: ['Bekliyor', 'İnceleme Bekliyor'] } };
        const [items, total] = await Promise.all([
            this.prisma.independenceDeclaration.findMany({
                where,
                skip,
                take,
                include: {
                    user: {
                        select: {
                            id: true,
                            displayName: true,
                            email: true,
                            title: true,
                            department: true,
                        },
                    },
                    audit: {
                        select: {
                            id: true,
                            title: true,
                            auditCode: true,
                        },
                    },
                },
                orderBy: sortBy ? { [sortBy]: sortDir } : { created_at: 'asc' },
            }),
            this.prisma.independenceDeclaration.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async getById(id: string) {
        const declaration = await this.prisma.independenceDeclaration.findUnique({
            where: { id },
            include: {
                user: {
                    select: {
                        id: true,
                        displayName: true,
                        email: true,
                        title: true,
                        department: true,
                    },
                },
                audit: true,
            },
        });
        if (!declaration) throw new NotFoundException('Bağımsızlık beyanı bulunamadı');
        return declaration;
    }

    /**
     * Beyan her ekrandan bu yolla verilir. Aynı yıl ya da aynı denetim için ikinci beyan verilemez;
     * çatışma bildirilen beyan yönetici incelemesine düşer, bildirilmeyen beyan parametreye göre
     * doğrudan yürürlüğe girer ya da onay bekler.
     */
    async create(user: any, data: BeyanOlusturDto) {
        const userId = user.userId || user.id;
        const auditId = data.auditId?.trim() || null;
        const tur = auditId ? 'Görev Bazlı' : data.declarationType || 'Yıllık';
        if (tur === 'Görev Bazlı' && !auditId) throw new BadRequestException('Görev bazlı beyan için denetim seçin.');

        const buYil = new Date().getFullYear();
        const year = data.year ?? buYil;
        if (year > buYil + 1) throw new BadRequestException('En fazla gelecek yıl için beyan verilebilir.');
        if (auditId) {
            const denetim = await this.prisma.audit.findFirst({ where: { id: auditId, isDeleted: false }, select: { id: true } });
            if (!denetim) throw new BadRequestException('Seçilen denetim bulunamadı.');
        }

        const alanlar = this.beyanAlanlari(data);
        const mevcut = await this.prisma.independenceDeclaration.findFirst({
            where: auditId ? { userId, auditId } : { userId, auditId: null, year },
            select: { id: true },
        });
        if (mevcut) {
            throw new ConflictException(auditId
                ? 'Bu denetim için daha önce beyan verdiniz.'
                : `${year} yılı beyanınızı daha önce verdiniz.`);
        }

        const status = this.ilkDurum(alanlar.catismaVar);
        const beyan = await this.prisma.independenceDeclaration.create({
            data: { userId, auditId, year, declarationType: tur, status, ...alanlar.veri, declaredAt: new Date() },
            include: {
                user: { select: { id: true, displayName: true } },
                audit: { select: { id: true, title: true, auditCode: true } },
            },
        });

        const kapsam = beyan.audit ? `${beyan.audit.auditCode || ''} ${beyan.audit.title}`.trim() : `${year} yılı`;
        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı Verildi',
            details: `${kapsam} beyanı verildi. Çıkar çatışması: ${alanlar.catismaVar ? 'bildirildi' : 'bildirilmedi'}. Durum: ${status}.`,
            targetType: 'IndependenceDeclaration',
            targetId: beyan.id,
        });
        if (status !== 'Onaylandı') await this.yoneticilereBildir(user, kapsam, alanlar.catismaVar);
        return beyan;
    }

    /** Oturum sahibinin yıllık beyan durumu; ekranlar uyarıyı buna göre gösterir. */
    async yillikDurum(user: any) {
        const yil = new Date().getFullYear();
        const beyan = await this.prisma.independenceDeclaration.findFirst({
            where: { userId: user.userId || user.id, year: yil, auditId: null },
            select: { status: true, reviewNotes: true },
        });
        return { yil, gerekli: yillikBeyanGerekliMi(user), durum: beyan?.status ?? null, not: beyan?.reviewNotes ?? null };
    }

    async update(id: string, user: any, data: BeyanGuncelleDto) {
        const userId = user.userId || user.id;
        const declaration = await this.getById(id);
        if (declaration.userId !== userId) throw new ForbiddenException('Bu beyanı düzenleme yetkiniz yok.');
        if (declaration.status === 'Onaylandı') throw new ForbiddenException('Onaylanmış beyan düzenlenemez.');

        const { catismaVar, veri } = this.beyanAlanlari({ ...declaration, ...data } as BeyanGuncelleDto);
        // Yöneticinin karar verdiği beyan düzeltildiğinde kendiliğinden yürürlüğe girmez, yeniden incelenir.
        const status = declaration.reviewedBy ? 'İnceleme Bekliyor' : this.ilkDurum(catismaVar);
        const updated = await this.prisma.independenceDeclaration.update({ where: { id }, data: { ...veri, status, declaredAt: new Date() } });

        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı Güncellendi',
            details: `Beyan güncellendi. Yeni durum: ${updated.status}`,
            targetType: 'IndependenceDeclaration',
            targetId: declaration.id,
        });
        if (status !== 'Onaylandı') await this.yoneticilereBildir(user, `${declaration.year ?? ''} ${declaration.declarationType}`.trim(), catismaVar);
        return updated;
    }

    private ilkDurum(catismaVar: boolean): string {
        if (catismaVar) return 'İnceleme Bekliyor';
        return getActiveGovernanceConfig().workflow.requireApprovalForCleanDeclaration ? 'Bekliyor' : 'Onaylandı';
    }

    private beyanAlanlari(data: BeyanGuncelleDto) {
        const metin = (v?: string | null) => v?.trim() || null;
        const veri = {
            hasFinancialLink: Boolean(data.hasFinancialLink),
            financialDetails: metin(data.financialDetails),
            hasFamilyLink: Boolean(data.hasFamilyLink),
            familyDetails: metin(data.familyDetails),
            hasPreviousRole: Boolean(data.hasPreviousRole),
            previousRoleDetails: metin(data.previousRoleDetails),
            hasOtherIssue: Boolean(data.hasOtherIssue),
            otherIssueDetails: metin(data.otherIssueDetails),
            conflictDetails: metin(data.conflictDetails),
        };
        const catismaVar = Boolean(data.hasConflict) || veri.hasFinancialLink || veri.hasFamilyLink || veri.hasPreviousRole || veri.hasOtherIssue;
        const aciklama = veri.conflictDetails || veri.financialDetails || veri.familyDetails || veri.previousRoleDetails || veri.otherIssueDetails;
        if (catismaVar && !aciklama) throw new BadRequestException('Bildirdiğiniz ilişkiyi ya da çatışmayı açıklayın.');
        return { catismaVar, veri: { ...veri, hasConflict: catismaVar } };
    }

    private async yoneticilereBildir(user: any, kapsam: string, catismaVar: boolean) {
        try {
            const yoneticiler = await this.prisma.user.findMany({
                where: {
                    isActive: true, isDeleted: false, id: { not: user.userId || user.id },
                    roles: { some: { role: { code: { in: ['AUDIT_MANAGER', 'AUDIT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] } } } },
                },
                select: { id: true },
            });
            await this.prisma.notification.createMany({
                data: yoneticiler.map(y => ({
                    userId: y.id,
                    title: catismaVar ? 'Çıkar çatışması bildirildi' : 'Bağımsızlık beyanı onay bekliyor',
                    description: `${user.displayName || user.username}, ${kapsam} beyanında ${catismaVar ? 'çıkar çatışması bildirdi. Beyan incelemenizi bekliyor.' : 'çatışma bildirmedi. Beyan onayınızı bekliyor.'}`,
                    type: catismaVar ? 'warning' : 'info',
                    category: 'BAĞIMSIZLIK',
                    link: '/audit/executive',
                    module: 'audit',
                })),
            });
        } catch (hata) {
            this.logger.warn(`Beyan bildirimi oluşturulamadı: ${hata}`);
        }
    }

    // Review declaration (admin only)
    async review(id: string, user: any, data: BeyanInceleDto) {
        const reviewerId = user.userId || user.id;
        const declaration = await this.getById(id);

        if (declaration.userId === reviewerId) {
            throw new ForbiddenException('Kendi beyanınızı inceleyip onaylayamazsınız.');
        }

        if (data.status !== 'Onaylandı' && !data.reviewNotes?.trim()) {
            throw new BadRequestException('Bu karar için gerekçe yazın.');
        }

        const reviewed = await this.prisma.independenceDeclaration.update({
            where: { id },
            data: {
                status: data.status,
                reviewedBy: reviewerId,
                reviewedAt: new Date(),
                reviewNotes: data.reviewNotes?.trim() || null,
            },
        });

        // Y2: Loglama
        await this.auditLogService.createLog({
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı İncelendi',
            details: `Bağımsızlık beyanı incelendi. Yeni durum: ${data.status}${data.reviewNotes?.trim() ? ` (${data.reviewNotes.trim()})` : ''}`,
            targetType: declaration.auditId ? 'Audit' : 'IndependenceDeclaration',
            targetId: declaration.auditId || declaration.id
        });

        try {
            await this.prisma.notification.create({
                data: {
                    userId: declaration.userId,
                    title: data.status === 'Onaylandı'
                        ? 'Bağımsızlık Beyanınız Onaylandı'
                        : 'Bağımsızlık Beyanınız Hakkında Kısıt / İnceleme Kararı',
                    description: data.status === 'Onaylandı'
                        ? `${declaration.year || ''} ${declaration.declarationType} bağımsızlık beyanınız yönetici tarafından onaylandı.`
                        : `${declaration.year || ''} ${declaration.declarationType} bağımsızlık beyanınız "${data.status}" olarak değerlendirildi. Not: ${data.reviewNotes?.trim() || '-'}`,
                    type: data.status === 'Onaylandı' ? 'success' : 'warning',
                    category: 'BAĞIMSIZLIK',
                    link: '/audit/profile',
                    module: 'audit',
                    isRead: false,
                },
            });
        } catch (notifyErr) {
            this.logger.warn(`Bağımsızlık inceleme bildirimi oluşturulamadı: ${notifyErr}`);
        }

        return reviewed;
    }

    // Upload signed document
    async uploadSignedDocument(id: string, user: any, filePath?: string) {
        const beyan = await this.getById(id);
        if (beyan.userId !== (user.userId || user.id)) throw new ForbiddenException('İmzalı belgeyi yalnızca beyan sahibi yükleyebilir.');
        if (!filePath) throw new BadRequestException('PDF dosyası seçin.');
        return this.prisma.independenceDeclaration.update({
            where: { id },
            data: { signaturePath: filePath },
        });
    }

    // Delete declaration
    async delete(id: string, user: any, isAdmin: boolean) {
        const userId = user.userId || user.id;
        const declaration = await this.getById(id);

        if (!isAdmin && declaration.userId !== userId) {
            throw new ForbiddenException('Bu beyanı silme yetkiniz yok');
        }

        if (declaration.status === 'Onaylandı') {
            throw new ForbiddenException('Onaylanmış beyan silinemez');
        }
        if (declaration.reviewedBy) {
            throw new ForbiddenException('Yöneticinin karar verdiği beyan silinemez. Beyanı düzelterek yeniden incelemeye gönderebilirsiniz.');
        }

        const result = await this.prisma.independenceDeclaration.delete({ where: { id } });

        // Y2: Loglama (Hard delete yapıldığı için silinme olayı loglanıyor)
        await this.auditLogService.createLog({ 
            user: user.displayName || user.username || 'Sistem',
            action: 'Bağımsızlık Beyanı Silindi',
            details: `Bağımsızlık beyanı silindi.`,
            targetType: declaration.auditId ? 'Audit' : 'IndependenceDeclaration',
            targetId: declaration.auditId || declaration.id // Silinmiş ID referans amaçlı loglanıyor
        });

        return result;
    }

    // Get stats
    async getStats() {
        const currentYear = new Date().getFullYear();
        const [all, pending, approved, withIssues] = await Promise.all([
            this.prisma.independenceDeclaration.count(),
            this.prisma.independenceDeclaration.count({ where: { status: { in: ['Bekliyor', 'İnceleme Bekliyor'] } } }),
            this.prisma.independenceDeclaration.count({ where: { status: 'Onaylandı' } }),
            this.prisma.independenceDeclaration.count({ where: { status: 'Sorun Var' } }),
        ]);

        // Users who haven't declared this year
        const usersWithDeclarations = await this.prisma.independenceDeclaration.findMany({
            where: { year: currentYear, auditId: null },
            select: { userId: true },
        });
        const userIdsWithDeclarations = new Set(usersWithDeclarations.map(d => d.userId));

        const allAuditors = await this.prisma.user.findMany({
            where: {
                isActive: true,
                isDeleted: false,
                roles: {
                    some: {
                        role: {
                            code: { in: SAHA_ROLLERI },
                        },
                    },
                },
            },
        });

        const pendingUsers = allAuditors.filter(u => !userIdsWithDeclarations.has(u.id));

        return {
            total: all,
            pending,
            approved,
            withIssues,
            currentYear,
            pendingUserCount: pendingUsers.length,
            pendingUsers: pendingUsers.map(u => ({
                id: u.id,
                displayName: u.displayName,
                email: u.email,
            })),
        };
    }
}
