import { Injectable, ForbiddenException, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from './audit-log.service';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import * as fs from 'fs';
import * as path from 'path';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

const ALLOWED_WP_SORT_FIELDS = new Set(['created_at', 'updated_at', 'title', 'status', 'version', 'category', 'preparedAt']);

@Injectable()
export class WorkpaperService {
    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService
    ) { }

    private async assertAuditEditable(auditId: string): Promise<void> {
        const audit = await this.prisma.audit.findUnique({
            where: { id: auditId },
            select: { id: true, status: true, isDeleted: true },
        });
        if (!audit || audit.isDeleted) {
            throw new NotFoundException('Denetim kaydı bulunamadı.');
        }
        if (audit.status === 'Tamamlandı') {
            throw new ForbiddenException('Mühürlenmiş veya tamamlanmış bir denetimin çalışma kağıtları değiştirilemez (IIA IPPF).');
        }
    }

    private sanitizeUploadName(originalName: string): { displayTitle: string; safeFileName: string } {
        const decoded = Buffer.from(originalName || 'calisma_kagidi', 'latin1').toString('utf8');
        const base = path.basename(decoded.replace(/\\/g, '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_') || 'calisma_kagidi';
        return { displayTitle: base, safeFileName: `${Date.now()}_${base}` };
    }

    private hasSupervisorOrManagerRole(user: any, auditSupervisorId?: string | null): boolean {
        if (!user) return false;
        const uid = user.id || user.userId;
        if (auditSupervisorId && uid === auditSupervisorId) return true;
        const codes: string[] = (user.roles || []).map((r: any) =>
            typeof r === 'string' ? r : r.code || r.role?.code || '',
        );
        return codes.some(c => ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'AUDIT_MANAGER', 'AUDIT_SUPERVISOR', 'AUDIT_EXECUTIVE', 'KURUL_BASKANI', 'GOZETIM_SORUMLUSU'].includes(c));
    }

    async getWorkpapers(auditId: string, params?: PaginationParams) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const safeSortBy = sortBy && ALLOWED_WP_SORT_FIELDS.has(sortBy) ? sortBy : undefined;
        const safeSortDir = sortDir === 'asc' ? 'asc' : 'desc';
        const where = { auditId, isDeleted: false };
        const [wps, total] = await Promise.all([
            this.prisma.auditWorkpaper.findMany({
                where,
                skip,
                take,
                include: {
                    preparer: { select: { id: true, displayName: true, title: true } },
                    reviewer: { select: { id: true, displayName: true, title: true } },
                    supervisor: { select: { id: true, displayName: true, title: true } },
                    lockedBy: { select: { id: true, displayName: true } },
                    notes: { orderBy: { created_at: 'desc' } }
                },
                orderBy: safeSortBy ? { [safeSortBy]: safeSortDir } : { created_at: 'desc' }
            }),
            this.prisma.auditWorkpaper.count({ where })
        ]);

        const items = await Promise.all(wps.map(async (wp) => {
            let size = 0;
            try {
                const filePath = await this.getWorkpaperAbsolutePath(wp);
                if (fs.existsSync(filePath)) {
                    size = fs.statSync(filePath).size;
                }
            } catch (e) {
                console.error('File size error:', e);
            }
            const plainWp = JSON.parse(JSON.stringify(wp));
            return { ...plainWp, size };
        }));

        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async createWorkpaper(auditId: string, userId: string, data: any) {
        await this.assertAuditEditable(auditId);
        // Arbitrary File Read koruması: fileUrl yalnızca izinli çalışma kâğıdı öneklerini taşıyabilir
        let safeFileUrl: string | undefined = undefined;
        if (typeof data.fileUrl === 'string' && data.fileUrl.trim()) {
            const trimmed = data.fileUrl.trim();
            if (!trimmed.startsWith('/secure-files/workpapers/') && !trimmed.startsWith('/uploads/workpapers/')) {
                throw new BadRequestException('Geçersiz çalışma kâğıdı dosya adresi.');
            }
            safeFileUrl = trimmed;
        }
        return this.prisma.auditWorkpaper.create({
            data: {
                auditId,
                title: data.title,
                fileUrl: safeFileUrl,
                fileType: data.fileType,
                category: data.category,
                status: 'Taslak',
                version: 1,
                preparerId: userId,
                preparedAt: new Date()
            }
        });
    }

    async uploadAndCreateWorkpaper(auditId: string, userId: string, file: any, category: string) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi');
        await this.assertAuditEditable(auditId);

        const safeAuditDir = path.basename(auditId.replace(/\\/g, '/'));
        const uploadDir = path.join(process.cwd(), 'uploads', 'workpapers', safeAuditDir);
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const { displayTitle, safeFileName } = this.sanitizeUploadName(file.originalname);
        const filePath = path.join(uploadDir, safeFileName);

        fs.writeFileSync(filePath, file.buffer);

        // Dosya türünü belirle
        const ext = path.extname(safeFileName).toLowerCase();
        let fileType = 'Diğer';
        if (['.pdf'].includes(ext)) fileType = 'PDF';
        else if (['.doc', '.docx'].includes(ext)) fileType = 'Word';
        else if (['.xls', '.xlsx'].includes(ext)) fileType = 'Excel';
        else if (['.jpg', '.png', '.jpeg'].includes(ext)) fileType = 'Resim';

        const wp = await this.prisma.auditWorkpaper.create({
            data: {
                auditId,
                title: displayTitle,
                fileUrl: `/secure-files/workpapers/${safeAuditDir}/${safeFileName}`,
                fileType: fileType,
                category: category || 'Genel',
                status: 'Taslak',
                version: 1,
                preparerId: userId,
                preparedAt: new Date()
            },
            include: {
                preparer: { select: { id: true, displayName: true, title: true } }
            }
        });

        const plainWp = JSON.parse(JSON.stringify(wp));
        let size = 0;
        try {
            if (fs.existsSync(filePath)) {
                size = fs.statSync(filePath).size;
            } else if (file.buffer) {
                size = file.buffer.length;
            }
        } catch (e) {
            if (file.buffer) size = file.buffer.length;
        }

        return { ...plainWp, size };
    }

    // ============================================
    // VERSİYON GEÇMİŞİ (AuditWorkpaperHistory)
    // ============================================

    async getWorkpaperHistory(id: string) {
        return this.prisma.auditWorkpaperHistory.findMany({
            where: { workpaperId: id },
            orderBy: { version: 'desc' }
        });
    }

    async updateWorkpaperFile(id: string, userId: string, file: any) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi');

        const wp = await this.prisma.auditWorkpaper.findUnique({ where: { id } });
        if (!wp) throw new NotFoundException('Çalışma kağıdı bulunamadı.');
        await this.assertAuditEditable(wp.auditId);

        if (wp.status === 'Onaylandı' || wp.status === 'Gözden Geçirildi') {
            throw new ForbiddenException('Onaylanmış veya gözden geçirilmiş çalışma kağıdının üzerine yeni dosya yüklenemez. Önce revizyon talebi açılmalıdır.');
        }

        // 1. Kilit kontrolü: Kilitliyse sadece kilitleyen kişi güncelleyebilir
        if (wp.lockedById && wp.lockedById !== userId) {
            throw new ForbiddenException('Bu çalışma kağıdı başka bir kullanıcı tarafından kilitlenmiş.');
        }

        // 2. Mevcut versiyonu History tablosuna kopyala (Geçmiş versiyonlama yaklaşımı)
        await this.prisma.auditWorkpaperHistory.create({
            data: {
                workpaperId: wp.id,
                version: wp.version,
                fileUrl: wp.fileUrl,
                fileType: wp.fileType,
                storedFileName: wp.title,
                changeReason: 'Yeni versiyon yüklendi',
                createdBy: userId
            }
        });

        // 3. Yeni dosyayı diske kaydet
        const safeAuditDir = path.basename(wp.auditId.replace(/\\/g, '/'));
        const uploadDir = path.join(process.cwd(), 'uploads', 'workpapers', safeAuditDir);
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        const { displayTitle, safeFileName } = this.sanitizeUploadName(file.originalname);
        const filePath = path.join(uploadDir, safeFileName);
        fs.writeFileSync(filePath, file.buffer);

        // Dosya türünü belirle
        const ext = path.extname(safeFileName).toLowerCase();
        let fileType = 'Diğer';
        if (['.pdf'].includes(ext)) fileType = 'PDF';
        else if (['.doc', '.docx'].includes(ext)) fileType = 'Word';
        else if (['.xls', '.xlsx'].includes(ext)) fileType = 'Excel';
        else if (['.jpg', '.png', '.jpeg'].includes(ext)) fileType = 'Resim';

        const wasRevisionPending = wp.status === 'Revizyon Bekliyor';
        const updatedWp = await this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                title: displayTitle,
                fileUrl: `/secure-files/workpapers/${safeAuditDir}/${safeFileName}`,
                fileType: fileType,
                version: { increment: 1 },
                status: 'Taslak' // Yeni dosya yüklendiğinde tekrar gözden geçirmeye hazır Taslak statüsüne geçer
            }
        });

        if (wasRevisionPending && wp.reviewerId) {
            await this.prisma.notification.create({
                data: {
                    userId: wp.reviewerId,
                    title: 'Revize Çalışma Kağıdı Yüklendi',
                    description: `"${updatedWp.title}" çalışma kağıdının revize v${updatedWp.version} sürümü yeniden gözden geçirmeniz için yüklendi.`,
                    type: 'info',
                    category: 'Çalışma Kağıdı',
                    module: 'audit',
                    link: `/audit/audits/${wp.auditId}?tab=workpapers`,
                },
            });
        }

        return updatedWp;
    }

    // ============================================
    // KİLİTLEME MEKANİZMASI (Check-out / Check-in)
    // ============================================

    /**
     * Çalışma kağıdını kilitle (Check-out).
     * Başka bir kullanıcı kilitliyken üzerinde değişiklik yapılamaz.
     */
    async lockWorkpaper(id: string, userId: string) {
        const wp = await this.prisma.auditWorkpaper.findUnique({ where: { id } });
        if (!wp) throw new NotFoundException('Çalışma kağıdı bulunamadı.');

        if (wp.lockedById && wp.lockedById !== userId) {
            throw new ConflictException('Bu çalışma kağıdı başka bir kullanıcı tarafından düzenlenmektedir. Lütfen kilidi kaldırmasını bekleyin.');
        }

        return this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                lockedById: userId,
                lockedAt: new Date()
            },
            include: {
                lockedBy: { select: { id: true, displayName: true } }
            }
        });
    }

    /**
     * Çalışma kağıdının kilidini kaldır (Check-in).
     * Yalnızca kilitleyen kişi veya yöneticiler kaldırabilir.
     */
    async unlockWorkpaper(id: string, userId: string, isAdmin: boolean = false) {
        const wp = await this.prisma.auditWorkpaper.findUnique({ where: { id } });
        if (!wp) throw new NotFoundException('Çalışma kağıdı bulunamadı.');

        if (wp.lockedById && wp.lockedById !== userId && !isAdmin) {
            throw new ForbiddenException('Bu çalışma kağıdının kilidini yalnızca kilitleyen kişi veya yöneticiler kaldırabilir.');
        }

        return this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                lockedById: null,
                lockedAt: null,
                version: { increment: 1 } // Her kilit kaldırma işlemini yeni bir versiyon olarak say
            }
        });
    }

    // ============================================
    // GÖZDEN GEÇİRME (Sign-Off / Review)
    // ============================================

    async signOffWorkpaper(id: string, userId: string, role: 'REVIEWER' | 'SUPERVISOR', user?: any) {
        const wp = await this.prisma.auditWorkpaper.findUnique({
            where: { id },
            include: { audit: { select: { id: true, title: true, supervisorId: true } } },
        });
        if (!wp) throw new NotFoundException('Çalışma kağıdı bulunamadı');

        // Kilitli bir çalışma kağıdı onaylanamaz
        if (wp.lockedById) {
            throw new ConflictException('Düzenleme kilidi bulunan bir çalışma kağıdı gözden geçirilemez. Önce kilidi kaldırılmalıdır.');
        }

        const enforceFourEyes = getActiveGovernanceConfig().workflow.enforceFourEyesOnApprovals;

        if (role === 'REVIEWER') {
            if (wp.status !== 'Taslak' && wp.status !== 'Revizyon Bekliyor') {
                throw new BadRequestException(`Gözden geçirme yalnızca "Taslak" veya "Revizyon Bekliyor" durumundaki çalışma kağıtlarına yapılabilir. Mevcut durum: ${wp.status}`);
            }
            if (enforceFourEyes && wp.preparerId && wp.preparerId === userId) {
                throw new ForbiddenException('Çalışma kağıdını hazırlayan müfettiş kendi çalışma kağıdını gözden geçiremez (4 Göz İlkesi).');
            }
            const updated = await this.prisma.auditWorkpaper.update({
                where: { id },
                data: {
                    status: 'Gözden Geçirildi',
                    reviewerId: userId,
                    reviewedAt: new Date()
                }
            });

            if (wp.audit?.supervisorId && wp.audit.supervisorId !== userId) {
                await this.prisma.notification.create({
                    data: {
                        userId: wp.audit.supervisorId,
                        title: 'Süpervizör Onayı Bekleyen Çalışma Kağıdı',
                        description: `"${wp.title}" çalışma kağıdı gözden geçirildi ve nihai süpervizör onayınızı bekliyor.`,
                        type: 'info',
                        category: 'Çalışma Kağıdı',
                        module: 'audit',
                        link: `/audit/audits/${wp.auditId}?tab=workpapers`,
                    },
                });
            }
            return updated;
        }

        if (role === 'SUPERVISOR') {
            if (!this.hasSupervisorOrManagerRole(user, wp.audit?.supervisorId)) {
                throw new ForbiddenException('Çalışma kağıdına Süpervizör onayı yalnızca denetimin Gözetim Sorumlusu veya Kurul Yöneticisi tarafından verilebilir.');
            }
            const activeTeamCount = wp.auditId
                ? await this.prisma.auditTeamMember.count({ where: { auditId: wp.auditId, aktif: true } })
                : 0;
            // 2 kişilik denetim ekiplerinde (1 Müfettiş + 1 Gözetim Sorumlusu) Gözetim Sorumlusu doğrudan veya inceleme sonrası onaylayabilir
            if (wp.status !== 'Gözden Geçirildi' && !(activeTeamCount <= 2 && wp.status === 'Taslak')) {
                throw new BadRequestException('Gözetim sorumlusu onayı yalnızca gözden geçirme tamamlanmış çalışma kağıtlarına yapılabilir. Önce gözden geçirme (REVIEWER) imzası gereklidir.');
            }
            if (enforceFourEyes) {
                if (wp.preparerId === userId) {
                    throw new ForbiddenException('Çalışma kağıdını hazırlayan kişi kendi çalışma kağıdına Süpervizör onayı veremez (4 Göz İlkesi).');
                }
                if (activeTeamCount >= 3 && wp.reviewerId === userId) {
                    throw new ForbiddenException('3 veya daha fazla üyeli denetim ekiplerinde gözden geçiren (Reviewer) ile onaylayan (Süpervizör) aynı kişi olamaz.');
                }
            }
            const updated = await this.prisma.auditWorkpaper.update({
                where: { id },
                data: {
                    status: 'Onaylandı',
                    reviewerId: wp.reviewerId || userId,
                    reviewedAt: wp.reviewedAt || new Date(),
                    supervisorId: userId,
                    supervisorApprovedAt: new Date()
                }
            });
            if (wp.preparerId) {
                await this.prisma.notification.create({
                    data: {
                        userId: wp.preparerId,
                        title: 'Çalışma Kağıdınız Onaylandı',
                        description: `"${wp.title}" çalışma kağıdı süpervizör onayından geçti.`,
                        type: 'success',
                        category: 'Çalışma Kağıdı',
                        module: 'audit',
                        link: `/audit/audits/${wp.auditId}?tab=workpapers`,
                    },
                });
            }
            return updated;
        }
    }

    /**
     * Revizyon Notu ile Geri Gönder.
     * Gözden geçiren kişi eksiklik tespit ederse, çalışma kağıdını "Revizyon Bekliyor" 
     * statüsüne çeker, denetçiye not bırakır ve bildirim gönderir. Versiyon artırılır.
     */
    async requestRevision(id: string, reviewerId: string, revisionNotes: string, user?: any) {
        if (!revisionNotes || !revisionNotes.trim()) {
            throw new BadRequestException('Revizyon talebi için gerekçe / açıklama yazılması zorunludur.');
        }

        const wp = await this.prisma.auditWorkpaper.findUnique({
            where: { id },
            include: { audit: { select: { supervisorId: true } } },
        });
        if (!wp || wp.isDeleted) throw new NotFoundException('Çalışma kâğıdı bulunamadı.');
        await this.assertAuditEditable(wp.auditId);
        if (wp.status === 'Onaylandı') {
            throw new ForbiddenException('Onaylanmış çalışma kâğıdı üzerinde revizyon talebi açılamaz.');
        }

        if (getActiveGovernanceConfig().workflow.enforceFourEyesOnApprovals && wp.preparerId === reviewerId && !this.hasSupervisorOrManagerRole(user, wp.audit?.supervisorId)) {
            throw new ForbiddenException('Hazırlayan kişi kendi çalışma kağıdı üzerinden revizyon talebi oluşturamaz.');
        }

        const reviewerRecord = await this.prisma.user.findUnique({
            where: { id: reviewerId },
            select: { displayName: true, username: true },
        });
        const authorName = user?.displayName || reviewerRecord?.displayName || reviewerRecord?.username || 'Gözetmen / İnceleyen';

        await this.prisma.reviewNote.create({
            data: {
                text: revisionNotes.trim(),
                authorId: reviewerId,
                authorName,
                type: 'CALISMA_KAGIDI',
                workpaperId: wp.id
            }
        });

        const updated = await this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                status: 'Revizyon Bekliyor',
                reviewerId: reviewerId,
                version: { increment: 1 }
            }
        });

        await this.auditLogService.createLog({
            user: authorName,
            action: 'Çalışma Kağıdı Revizyon İsteği',
            details: `"${wp.title}" için revizyon istendi: ${revisionNotes.trim()}`,
            targetType: 'AuditWorkpaper',
            targetId: wp.id,
        });

        if (wp.preparerId && wp.preparerId !== reviewerId) {
            await this.prisma.notification.create({
                data: {
                    userId: wp.preparerId,
                    title: 'Çalışma Kağıdınız İçin Revizyon İstendi',
                    description: `"${wp.title}" (${authorName}): ${revisionNotes.trim()}`,
                    type: 'warning',
                    category: 'Çalışma Kağıdı Revizyonu',
                    module: 'audit',
                    link: `/audit/audits/${wp.auditId}?tab=workpapers`,
                },
            });
        }

        return updated;
    }

    // ============================================
    // SİLME KORUMASI
    // ============================================

    async deleteWorkpaper(id: string, userId?: string) {
        const wp = await this.prisma.auditWorkpaper.findUnique({ where: { id } });
        if (!wp) throw new NotFoundException('Çalışma kağıdı bulunamadı.');
        await this.assertAuditEditable(wp.auditId);

        // Gözden geçirilmiş veya Onaylanmış belgelerin silinmesini engelle
        if (wp.status === 'Gözden Geçirildi' || wp.status === 'Onaylandı') {
            throw new ForbiddenException('Gözden geçirme tamamlanmış veya onaylanmış çalışma kağıtları silinemez. Lütfen yöneticinize başvurun.');
        }

        // Kilitli çalışma kağıdı silinemez
        if (wp.lockedById) {
            throw new BadRequestException('Düzenleme kilidi bulunan bir çalışma kağıdı silinemez. Önce kilidi kaldırın.');
        }

        // Kalıcı silme yerine "Soft Delete" kullan
        return this.prisma.auditWorkpaper.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedById: userId || null,
                deletionReason: 'Kullanıcı tarafından silindi'
            }
        });
    }

    // ============================================
    // ŞABLONDAN OLUŞTURMA
    // ============================================

    async createFromTemplate(auditId: string, userId: string, templateId: string) {
        await this.assertAuditEditable(auditId);
        const template = await this.prisma.workpaperTemplate.findUnique({
            where: { id: templateId }
        });
        if (!template) throw new NotFoundException('Şablon bulunamadı');

        return this.prisma.auditWorkpaper.create({
            data: {
                auditId,
                title: template.name,
                fileUrl: template.templatePath,
                fileType: template.format,
                category: template.category,
                status: 'Taslak',
                version: 1,
                preparerId: userId,
                preparedAt: new Date()
            }
        });
    }

    async getWorkpaperById(id: string) {
        return this.prisma.auditWorkpaper.findUnique({
            where: { id }
        });
    }

    /**
     * Çalışma kağıdının sunucudaki tam yolunu döner.
     */
    async getWorkpaperAbsolutePath(wp: any): Promise<string> {
        const rootDir = path.resolve(process.cwd());
        let candidatePath: string;

        const workpapersRoot = path.resolve(rootDir, 'uploads', 'workpapers');
        const safeAuditId = path.basename(wp.auditId || '');

        if (wp.fileUrl.startsWith('/secure-files/workpapers/')) {
            const parts = wp.fileUrl.split('/');
            const filename = path.basename(parts[parts.length - 1] || '');
            candidatePath = path.resolve(workpapersRoot, safeAuditId, filename);
        } else if (wp.fileUrl.startsWith('/uploads/workpapers/')) {
            const rel = wp.fileUrl.replace(/^\/uploads\/workpapers\//, '');
            candidatePath = path.resolve(workpapersRoot, rel);
        } else {
            throw new ForbiddenException('Güvenlik ihlali: Yalnızca çalışma kâğıdı dizinindeki dosyalara erişilebilir.');
        }

        if (!candidatePath.startsWith(workpapersRoot + path.sep)) {
            throw new ForbiddenException('Güvenlik ihlali: Geçersiz dosya yolu.');
        }

        return candidatePath;
    }

    async logDownload(wp: any, user: any) {
        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'Sistem',
            action: 'ÇALIŞMA_KAĞIDI_İNDİRİLDİ',
            details: `Çalışma kağıdı dosyası indirildi: ${wp.title} (${wp.fileUrl})`,
            targetType: 'Workpaper',
            targetId: wp.id,
            auditId: wp.auditId
        });
    }
}
