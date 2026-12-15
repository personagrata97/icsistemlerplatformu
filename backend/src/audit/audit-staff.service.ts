import { Injectable, Logger, ConflictException, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from './audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class AuditStaffService {
    private readonly logger = new Logger(AuditStaffService.name);

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private notificationService?: NotificationService
    ) {}

    private isAdmin(user: any) {
        return user?.roles?.includes('ADMIN') || user?.roles?.includes('SYSTEM_ADMIN') || user?.roles?.includes('AUDIT_MANAGER') || user?.roles?.includes('AUDIT_ADMIN') || user?.roles?.includes('BOARD') || user?.roles?.includes('AUDIT_SUPERVISOR');
    }

    async getStaff(params?: PaginationParams & { search?: string }) {
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        try {
            const where: any = {
                isDeleted: false,
                OR: [
                    { department: 'Teftiş Kurulu' },
                    { department: 'İç Denetim' },
                    { roles: { some: { role: { code: { in: ['AUDIT_ADMIN', 'AUDIT_INSPECTOR', 'AUDIT_UNIT', 'ADMIN', 'AUDIT_VIEWER', 'AUDIT_SUPERVISOR'] } } } } }
                ]
            };

            if (params?.search) {
                where.AND = {
                    OR: [
                        { displayName: { contains: params.search, mode: 'insensitive' } },
                        { username: { contains: params.search, mode: 'insensitive' } },
                        { email: { contains: params.search, mode: 'insensitive' } }
                    ]
                };
            }

            const [users, total] = await Promise.all([
                this.prisma.user.findMany({
                    where,
                    skip,
                    take,
                    include: {
                        roles: {
                            include: {
                                role: true
                            }
                        },
                        promotions: {
                            orderBy: { promotionDate: 'desc' }
                        }
                    },
                    orderBy: sortBy ? { [sortBy]: sortDir } : { displayName: 'asc' }
                }),
                this.prisma.user.count({ where })
            ]);

            const items = users.map(user => {
                const roleObj = user.roles?.find((r: any) => r.role?.code.startsWith('AUDIT_')) || user.roles?.[0];
                let roleName = 'Müfettiş';
                if (roleObj && roleObj.role) {
                    if (roleObj.role.code === 'AUDIT_ADMIN') roleName = 'Teftiş Kurulu Müdürü';
                    else if (roleObj.role.code === 'ADMIN') roleName = 'Sistem Yöneticisi';
                    else if (roleObj.role.code === 'AUDIT_VIEWER') roleName = 'İzleyici';
                    else if (roleObj.role.code === 'AUDIT_SUPERVISOR') roleName = 'Gözetim Sorumlusu';
                }

                let certs = [];
                try {
                    if (user.certifications) {
                        certs = JSON.parse(user.certifications);
                    }
                } catch (e) {
                    certs = [];
                }

                return {
                    id: user.id,
                    username: user.username,
                    displayName: user.displayName || user.username,
                    email: user.email,
                    title: user.title || roleName,
                    role: roleName,
                    roleCode: roleObj?.role?.code || 'AUDIT_INSPECTOR',
                    department: user.department || 'Teftiş Kurulu',
                    avatarUrl: user.photoUrl,
                    phone: user.phoneNumber,
                    certifications: certs,
                    active: user.isActive !== false,
                    joinedAt: user.createdAt,
                    promotions: user.promotions || []
                };
            });

            return buildPaginatedResponse(items, total, page, pageSize);
        } catch (error) {
            this.logger.error('Failed to get staff list:', error);
            return buildPaginatedResponse([], 0, page, pageSize);
        }
    }

    async getCpeStats(year: number, user?: any) {
        const isAdmin = this.isAdmin(user);
        try {
            const staffList = await this.prisma.user.findMany({
                where: {
                    isDeleted: false,
                    OR: [
                        { department: 'Teftiş Kurulu' },
                        { department: 'İç Denetim' },
                        { roles: { some: { role: { code: { in: ['AUDIT_ADMIN', 'AUDIT_INSPECTOR', 'AUDIT_UNIT', 'ADMIN', 'AUDIT_VIEWER', 'AUDIT_SUPERVISOR'] } } } } }
                    ]
                },
                include: {
                    trainings: {
                        where: {
                            status: 'Tamamlandı'
                        }
                    }
                },
                orderBy: { displayName: 'asc' }
            });

            return staffList.map(staff => {
                // Filter current year
                const currentYearTrainings = staff.trainings.filter(t => new Date(t.startDate).getFullYear() === year);
                // Filter previous year
                const prevYearTrainings = staff.trainings.filter(t => new Date(t.startDate).getFullYear() === (year - 1));

                const currentYearHours = currentYearTrainings.reduce((sum, t) => sum + (t.hours || 0), 0);
                const prevYearHours = prevYearTrainings.reduce((sum, t) => sum + (t.hours || 0), 0);

                let trend = 'same';
                if (currentYearHours > prevYearHours) trend = 'up';
                else if (currentYearHours < prevYearHours) trend = 'down';

                const isSelf = user?.id === staff.id;
                const canViewDetails = isAdmin || isSelf;

                return {
                    id: staff.id,
                    name: staff.displayName || staff.username,
                    title: staff.title || 'Belirtilmemiş',
                    totalHours: currentYearHours,
                    previousYearHours: prevYearHours,
                    trend: trend,
                    trainings: canViewDetails ? currentYearTrainings : []
                };
            });
        } catch (error) {
            this.logger.error('Failed to get CPE stats:', error);
            throw new Error('CPE istatistikleri alınırken bir hata oluştu');
        }
    }

    async createStaff(data: any) {
        // Map frontend role name to DB Role Code
        let roleCode = 'AUDIT_INSPECTOR'; // Default
        if (data.role === 'Teftiş Kurulu Müdürü' || data.role === 'Yönetici') roleCode = 'AUDIT_ADMIN';
        else if (data.role === 'Sistem Yöneticisi' || data.role === 'Admin') roleCode = 'ADMIN';
        else if (data.role === 'İzleyici') roleCode = 'AUDIT_VIEWER';
        else if (data.role === 'Gözetim Sorumlusu') roleCode = 'AUDIT_SUPERVISOR';

        const role = await this.prisma.role.findFirst({ where: { code: roleCode } });
        if (!role) {
            this.logger.warn(`Role ${roleCode} not found, defaulting to basic user creation without explicit role link if fallback fails.`);
        }

        try {
            const newUser = await this.prisma.user.create({
                data: {
                    username: data.employeeId, // Assuming employeeId is unique username
                    displayName: `${data.firstName} ${data.lastName}`,
                    email: data.email,
                    department: 'Teftiş Kurulu',
                    title: data.title,
                    registerNumber: data.employeeId,
                    phoneNumber: data.phone,
                    jobStartDate: data.hireDate,
                    jobDescription: data.jobDescription,
                    certifications: JSON.stringify(data.certifications || []),
                    isActive: data.status === 'Aktif',
                    isAdUser: false,
                    // Create relationship directly if role exists
                    roles: role ? {
                        create: {
                            roleId: role.id
                        }
                    } : undefined
                }
            });


            // Log creation
            try {
                // Ensure createLog is available or use a safe wrapper
                await this.auditLogService.createLog({ 
                    user: 'System', // Or current user if passed
                    action: 'Personel Oluşturuldu',
                    details: `Personel "${newUser.displayName}" (${newUser.username}) oluşturuldu.`,
                    targetType: 'Staff',
                    targetId: newUser.id
                });
            } catch (e) {
                this.logger.warn('Failed to log staff creation: ' + e.message);
            }

            return newUser;
        } catch (error: any) {
            if (error.code === 'P2002') {
                throw new ConflictException('Bu sicil numarası ile kayıtlı bir kullanıcı zaten mevcut.');
            }
            this.logger.error('Personel oluşturulurken hata:', error);
            throw new Error('Personel oluşturulamadı. Lütfen tekrar deneyiniz.');
        }
    }

    async updateStaff(id: string, data: any, user: any) {
        const userId = user?.id || user?.sub || user?.userId;
        const isSelfUpdate = userId === id;
        const isAdmin = this.isAdmin(user);

        if (!isAdmin && !isSelfUpdate) {
            this.logger.warn(`Unauthorized staff update attempt. Actor: ${userId}, Target: ${id}`);
            throw new ForbiddenException('Bu işlem sadece yöneticiler veya profil sahibi içindir.');
        }

        const staff = await this.prisma.user.findUnique({ where: { id } });
        if (!staff) throw new NotFoundException('Personel bulunamadı');

        // Check if status is changing to 'Pasif'
        const isStaffActive = staff.isActive;
        const currentStatus = isStaffActive ? 'Aktif' : 'Pasif';

        if (data.status === 'Pasif' && currentStatus !== 'Pasif') {
            // Create a history record for leaving the department/role
            await this.prisma.userPromotion.create({
                data: {
                    userId: id,
                    title: staff.title || 'Belirtilmemiş',
                    previousTitle: staff.title,
                    department: staff.department, // Record the department they are leaving
                    type: data.passiveReason || 'Pasif',
                    promotionDate: new Date(),
                    endDate: new Date(),
                    notes: `Durum Pasif'e çekildi. Nedeni: ${data.passiveReason || 'Belirtilmedi'}`
                }
            });
        }

        if (!isAdmin && (data.role !== undefined || data.status !== undefined || data.isActive !== undefined || data.department !== undefined || data.title !== undefined)) {
            this.logger.warn(`Privilege escalation / unauthorized restricted field update blocked. Actor: ${userId}, Target: ${id}`);
            throw new ForbiddenException('Rol, unvan, birim veya aktiflik durumu yalnızca yöneticiler tarafından değiştirilebilir.');
        }

        const resolvedIsActive =
            data.status !== undefined
                ? data.status === 'Aktif'
                : data.isActive !== undefined
                ? Boolean(data.isActive)
                : staff.isActive;

        try {
            // Update basic info (self-update yalnızca kişisel profil alanlarını güncelleyebilir)
            const updatePayload: any = {
                email: data.email !== undefined ? data.email : undefined,
                phoneNumber: data.phone !== undefined ? data.phone : data.phoneNumber,
                displayName: data.firstName && data.lastName ? `${data.firstName} ${data.lastName}` : data.displayName,
                summary: data.summary,
                jobDescription: data.jobDescription,
                photoUrl: data.photoUrl,
                skills: data.skills,
                certifications: data.certifications !== undefined
                    ? (typeof data.certifications === 'string' ? data.certifications : JSON.stringify(data.certifications))
                    : undefined,
            };

            if (isAdmin) {
                updatePayload.registerNumber = data.employeeId !== undefined ? data.employeeId : data.registerNumber;
                updatePayload.title = data.title;
                updatePayload.department = data.department;
                updatePayload.isActive = resolvedIsActive;
                if (data.hireDate !== undefined || data.jobStartDate !== undefined) {
                    updatePayload.jobStartDate = data.hireDate ? new Date(data.hireDate).toISOString() : (data.jobStartDate || null);
                }
                if (data.status !== undefined) {
                    updatePayload.departureDate = data.status === 'Pasif'
                        ? (data.departureDate ? new Date(data.departureDate).toISOString() : new Date().toISOString())
                        : null;
                    updatePayload.separationReason = data.status === 'Pasif'
                        ? (data.passiveReason || 'Belirtilmedi')
                        : null;
                }
            }

            const updatedUser = await this.prisma.user.update({
                where: { id },
                data: updatePayload,
            });

            // Log basic update
            const currentUser = user || { username: 'System' };
            await this.auditLogService.createLog({
                user: currentUser.displayName || currentUser.username || 'System',
                action: 'Personel Güncellendi',
                details: `Personel "${updatedUser.displayName}" (${updatedUser.username}) bilgileri güncellendi.`,
                targetType: 'Staff',
                targetId: updatedUser.id,
                changeData: updatePayload
            });

            // Handle Role Update if provided (yalnızca yöneticiler için)
            if (isAdmin && data.role) {
                let roleCode = 'AUDIT_INSPECTOR';
                if (data.role === 'Teftiş Kurulu Müdürü' || data.role === 'Yönetici') roleCode = 'AUDIT_ADMIN';
                else if (data.role === 'Sistem Yöneticisi' || data.role === 'Admin') roleCode = 'ADMIN';
                else if (data.role === 'İzleyici') roleCode = 'AUDIT_VIEWER';
                else if (data.role === 'Gözetim Sorumlusu') roleCode = 'AUDIT_SUPERVISOR';

                const role = await this.prisma.role.findFirst({ where: { code: roleCode } });

                if (role) {
                    await this.prisma.userRole.deleteMany({ where: { userId: id } });
                    await this.prisma.userRole.create({
                        data: {
                            userId: id,
                            roleId: role.id
                        }
                    });
                }
            }

            const { passwordHash: _ph, failedLoginAttempts: _fla, lockedUntil: _lu, ...safeUpdatedUser } = updatedUser as any;
            return safeUpdatedUser;
        } catch (error) {
            if (error instanceof ForbiddenException || error instanceof NotFoundException) throw error;
            this.logger.error('Personel güncellenirken hata:', error);
            throw new BadRequestException('Personel güncellenemedi.');
        }
    }

    async addStaffPromotion(id: string, data: any, user: any) {
        if (!this.isAdmin(user)) throw new ForbiddenException('Yetkisiz işlem. Sadece yöneticiler terfi ekleyebilir.');

        const staff = await this.prisma.user.findUnique({ where: { id } });
        if (!staff) throw new NotFoundException('Personel bulunamadı');

        try {
            // 1. Create Promotion Record
            const promotion = await this.prisma.userPromotion.create({
                data: {
                    userId: id,
                    title: data.newTitle || data.title, // Handle both just in case
                    previousTitle: data.previousTitle || staff.title || 'Belirtilmemiş',
                    department: data.department || staff.department,
                    promotionDate: new Date(data.date || data.promotionDate),
                    type: data.type || 'Terfi',
                    endDate: data.endDate ? new Date(data.endDate) : null,
                    notes: data.notes
                }
            });

            // 2. Update User's current title ONLY if not a temporary assignment (no endDate)
            if (!data.endDate) {
                await this.prisma.user.update({
                    where: { id },
                    data: {
                        title: data.newTitle || data.title,
                        department: data.department || staff.department
                    }
                });
            }

            // 3. Log it
            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Terfi Eklendi',
                details: `Personel terfi etti: ${data.newTitle || data.title} (Eski: ${staff.title || '-'})`,
                targetType: 'Staff',
                targetId: id
            });

            return promotion;
        } catch (error) {
            this.logger.error('Terfi eklenirken hata:', error);
            throw new Error('Terfi eklenemedi.');
        }
    }

    async updateStaffPromotion(id: string, data: any, user: any) {
        const promo = await this.prisma.userPromotion.findUnique({ where: { id } });
        if (!promo) throw new NotFoundException('Terfi kaydı bulunamadı');
        // Permission check
        if (!this.isAdmin(user)) throw new ForbiddenException('Yetkisiz işlem.');

        try {
            const updatedPromo = await this.prisma.userPromotion.update({
                where: { id },
                data: {
                    title: data.title,
                    previousTitle: data.previousTitle,
                    type: data.type,
                    promotionDate: new Date(data.promotionDate),
                    endDate: data.endDate ? new Date(data.endDate) : null,
                    notes: data.notes
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Terfi Güncellendi',
                details: `Personel terfi kaydı güncellendi: ${updatedPromo.title}`,
                targetType: 'Staff',
                targetId: promo.userId,
                changeData: data
            });

            return updatedPromo;
        } catch (error) {
            this.logger.error('Terfi güncellenirken hata:', error);
            throw new Error('Terfi güncellenemedi.');
        }
    }

    async deleteStaffPromotion(id: string, user: any, reason?: string) {
        const promo = await this.prisma.userPromotion.findUnique({ where: { id } });
        if (!promo) throw new NotFoundException('Terfi kaydı bulunamadı');
        if (!this.isAdmin(user)) throw new ForbiddenException('Yetkisiz işlem.');
        const finalReason = (reason || user?.reason || '').trim();
        if (!finalReason) throw new BadRequestException('Terfi kaydını silmek için gerekçe belirtilmesi zorunludur.');

        try {
            const updated = await this.prisma.userPromotion.update({
                where: { id },
                data: {
                    isDeleted: true,
                    deletedAt: new Date(),
                    deletedById: user.id || user.sub,
                    deleteReason: finalReason,
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Terfi Silindi (Kurtarılabilir)',
                details: `Personel terfi kaydı silindi: ${promo.title} — Gerekçe: ${finalReason}`,
                targetType: 'Staff',
                targetId: promo.userId
            });

            return updated;
        } catch (error) {
            this.logger.error('Terfi silinirken hata:', error);
            throw new Error('Terfi silinemedi.');
        }
    }

    async getStaffProfile(id: string, user?: any) {
        const isSelf = user?.id === id;
        const canManage = this.isAdmin(user);
        const hasFullAccess = isSelf || canManage;
        const staff = await this.prisma.user.findUnique({
            where: { id },
            include: {
                roles: { include: { role: true } },
                promotions: { where: { isDeleted: false }, orderBy: { promotionDate: 'desc' } },
                experiences: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } },
                education: { where: { isDeleted: false }, orderBy: { graduationYear: 'desc' } },
                trainings: {
                    where: { isDeleted: false },
                    orderBy: { startDate: 'desc' },
                    include: { batch: true }
                },
                leaves: { where: { isDeleted: false }, orderBy: { startDate: 'desc' } }
            }
        });
        if (!staff) throw new NotFoundException('Personel bulunamadı');

        // Determine primary role for display
        const roleObj = staff.roles?.find((r: any) => r.role?.code.startsWith('AUDIT_')) || staff.roles?.[0];
        let roleName = 'Müfettiş';
        if (roleObj && roleObj.role) {
            if (roleObj.role.code === 'AUDIT_ADMIN') roleName = 'Teftiş Kurulu Müdürü';
            else if (roleObj.role.code === 'ADMIN') roleName = 'Sistem Yöneticisi';
            else if (roleObj.role.code === 'AUDIT_VIEWER') roleName = 'İzleyici';
            else if (roleObj.role.code === 'AUDIT_SUPERVISOR') roleName = 'Gözetim Sorumlusu';
        }

        let certs = [];
        try {
            if (staff.certifications) {
                if (typeof staff.certifications === 'string') {
                    if (staff.certifications.trim().startsWith('[')) {
                        certs = JSON.parse(staff.certifications);
                    } else if (staff.certifications.trim() !== '') {
                        certs = [staff.certifications];
                    }
                } else if (Array.isArray(staff.certifications)) {
                    certs = staff.certifications;
                }
            }
        } catch (e) {
            this.logger.warn(`Failed to parse certifications for user ${staff.username}: ${e}`);
            certs = [];
        }

        // 5. Training merging (legacy + new)
        let trainings: any[] = staff.trainings || [];
        try {
            // Check for legacy trainings if needed
            const legacyTrainings = await this.prisma.auditEducation.findMany({
                where: { status: 'Tamamlandı' }
            });
            const participantLegacy = legacyTrainings.filter(edu => {
                try {
                    const participants = JSON.parse(edu.participantList || '[]');
                    return Array.isArray(participants) && participants.includes(id);
                } catch { return false; }
            }).map(edu => ({
                id: `legacy-${edu.id}`,
                name: edu.title,
                provider: edu.provider,
                startDate: edu.date,
                endDate: edu.date,
                status: edu.status,
                isLegacy: true
            }));
            trainings = [...trainings, ...participantLegacy];
        } catch (e) {
            this.logger.warn(`Failed to fetch legacy trainings: ${e.message}`);
        }

        const { passwordHash: _ph, failedLoginAttempts: _fla, lockedUntil: _lu, ...safeStaff } = staff as any;

        return {
            ...safeStaff,
            firstName: staff.displayName ? staff.displayName.split(' ')[0] : '',
            lastName: staff.displayName ? staff.displayName.split(' ').slice(1).join(' ') : '',
            name: staff.displayName || staff.username,
            title: staff.title || '',
            employeeId: staff.registerNumber || staff.username,
            hireDate: staff.jobStartDate || '',
            email: staff.email || '',
            phone: staff.phoneNumber || '',
            status: staff.isActive ? 'Aktif' : 'Pasif',
            certifications: staff.certifications || '',
            jobDescription: staff.jobDescription || '',
            role: roleName,
            trainings: hasFullAccess ? trainings : [],
            experiences: hasFullAccess ? staff.experiences : [],
            education: hasFullAccess ? staff.education : [],
            leaves: hasFullAccess ? staff.leaves : []
        };
    }

    async addStaffTraining(userId: string, data: any, user?: any) {
        const actorId = user?.id || user?.sub || user?.userId;
        if (!user || (!this.isAdmin(user) && actorId !== userId)) {
            throw new ForbiddenException('Yetkisiz işlem: Başka bir personelin eğitim bilgisini ekleyemezsiniz.');
        }

        const training = await this.prisma.userTraining.create({
            data: {
                userId,
                name: data.name,
                provider: data.provider || 'Kurum İçi',
                hours: data.hours !== undefined ? Number(data.hours) : 0,
                status: data.status || 'Tamamlandı',
                description: data.description || null,
                startDate: data.startDate ? new Date(data.startDate) : new Date(),
                endDate: data.endDate ? new Date(data.endDate) : new Date(),
            }
        });

        const actorName = user.displayName || user.username || 'System';
        await this.auditLogService.createLog({
            user: actorName,
            action: 'PERSONEL_EGITIMI_EKLENDI',
            details: `Personele yeni eğitim kaydı eklendi: "${training.name}" (${training.hours} Saat)`,
            targetType: 'Staff',
            targetId: userId,
            changeData: JSON.stringify({ name: training.name, provider: training.provider, hours: training.hours })
        });

        return training;
    }

    async updateStaffTraining(id: string, data: any, user?: any) {
        const training = await this.prisma.userTraining.findUnique({ where: { id } });
        if (!training) throw new NotFoundException('Eğitim bulunamadı');

        const actorId = user?.id || user?.sub || user?.userId;
        if (!user || (!this.isAdmin(user) && actorId !== training.userId)) {
            throw new ForbiddenException('Yetkisiz işlem: Bu eğitim kaydını güncelleme yetkiniz bulunmamaktadır.');
        }

        const updated = await this.prisma.userTraining.update({
            where: { id },
            data: {
                name: data.name,
                provider: data.provider,
                hours: data.hours !== undefined ? Number(data.hours) : undefined,
                status: data.status,
                description: data.description,
                startDate: data.startDate ? new Date(data.startDate) : undefined,
                endDate: data.endDate ? new Date(data.endDate) : undefined,
            }
        });

        const actorName = user?.displayName || user?.username || 'System';
        await this.auditLogService.createLog({
            user: actorName,
            action: 'PERSONEL_EGITIMI_GUNCELLESTI',
            details: `Personel eğitim kaydı güncellendi: "${updated.name}"`,
            targetType: 'Staff',
            targetId: training.userId,
            changeData: JSON.stringify(data)
        });

        return updated;
    }

    async deleteStaffTraining(id: string, user: any, reason?: string) {
        const training = await this.prisma.userTraining.findUnique({ where: { id } });
        if (!training) throw new NotFoundException('Eğitim bulunamadı');
        if (!this.isAdmin(user) && user.id !== training.userId) {
            throw new ForbiddenException('Eğitim silme işlemi için yetkiniz bulunmamaktadır.');
        }
        const finalReason = (reason || user?.reason || '').trim();
        if (!finalReason) throw new BadRequestException('Eğitim kaydını silmek için gerekçe belirtilmesi zorunludur.');

        const deleted = await this.prisma.userTraining.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedById: user.id || user.sub,
                deleteReason: finalReason,
            }
        });

        const actorName = user?.displayName || user?.username || 'System';
        await this.auditLogService.createLog({
            user: actorName,
            action: 'PERSONEL_EGITIMI_SILINDI',
            details: `Personel eğitim kaydı silindi (Kurtarılabilir): "${training.name}" — Gerekçe: ${finalReason}`,
            targetType: 'Staff',
            targetId: training.userId
        });

        return deleted;
    }

    async addStaffExperience(userId: string, data: any, user: any) {
        if (!this.isAdmin(user) && user.id !== userId) throw new ForbiddenException('Yetkisiz işlem.');
        try {
            const exp = await this.prisma.userExperience.create({
                data: {
                    userId,
                    companyName: data.companyName,
                    position: data.position,
                    department: data.department,
                    startDate: new Date(data.startDate),
                    endDate: data.endDate ? new Date(data.endDate) : null,
                    description: data.description,
                    careerPaths: data.careerPaths || '[]',
                    isCurrent: !!data.isCurrent
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Deneyimi Eklendi',
                details: `Yeni iş deneyimi eklendi: ${exp.companyName} - ${exp.position}`,
                targetType: 'Staff',
                targetId: userId,
                changeData: data
            });

            return exp;
        } catch (error) {
            throw new Error('Deneyim eklenirken hata oluştu.');
        }
    }

    async updateStaffExperience(id: string, data: any, user: any) {
        const exp = await this.prisma.userExperience.findUnique({ where: { id } });
        if (!exp) throw new NotFoundException('Deneyim bulunamadı');
        if (!this.isAdmin(user) && user.id !== exp.userId) throw new ForbiddenException('Yetkisiz işlem.');

        try {
            const updatedExp = await this.prisma.userExperience.update({
                where: { id },
                data: {
                    companyName: data.companyName,
                    position: data.position,
                    department: data.department,
                    startDate: new Date(data.startDate),
                    endDate: data.endDate ? new Date(data.endDate) : null,
                    description: data.description,
                    careerPaths: data.careerPaths || '[]',
                    isCurrent: !!data.isCurrent
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Deneyimi Güncellendi',
                details: `İş deneyimi güncellendi: ${updatedExp.companyName} - ${updatedExp.position}`,
                targetType: 'Staff',
                targetId: exp.userId,
                changeData: data
            });

            return updatedExp;
        } catch (error) {
            throw new Error('Deneyim güncellenirken hata oluştu.');
        }
    }

    async deleteStaffExperience(id: string, user: any, reason?: string) {
        const exp = await this.prisma.userExperience.findUnique({ where: { id } });
        if (!exp) throw new NotFoundException('Deneyim bulunamadı');
        if (!this.isAdmin(user) && user.id !== exp.userId) throw new ForbiddenException('Yetkisiz işlem.');
        const finalReason = (reason || user?.reason || '').trim();
        if (!finalReason) throw new BadRequestException('Deneyim kaydını silmek için gerekçe belirtilmesi zorunludur.');

        try {
            const updated = await this.prisma.userExperience.update({
                where: { id },
                data: {
                    isDeleted: true,
                    deletedAt: new Date(),
                    deletedById: user.id || user.sub,
                    deleteReason: finalReason,
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Deneyimi Silindi (Kurtarılabilir)',
                details: `İş deneyimi silindi: ${exp.companyName} - ${exp.position} — Gerekçe: ${finalReason}`,
                targetType: 'Staff',
                targetId: exp.userId
            });

            return updated;
        } catch (error) {
            throw new Error('Deneyim silinirken hata oluştu.');
        }
    }

    async addStaffEducation(userId: string, data: any, user: any) {
        if (!this.isAdmin(user) && user.id !== userId) throw new ForbiddenException('Yetkisiz işlem.');
        try {
            const edu = await this.prisma.userEducation.create({
                data: {
                    userId,
                    schoolName: data.schoolName,
                    faculty: data.faculty,
                    department: data.department,
                    degree: data.degree,
                    graduationYear: data.graduationYear ? parseInt(data.graduationYear) : null,
                    startDate: data.startDate ? new Date(data.startDate) : null,
                    endDate: data.endDate ? new Date(data.endDate) : null
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Eğitimi Eklendi',
                details: `Yeni eğitim bilgisi eklendi: ${edu.schoolName} - ${edu.department}`,
                targetType: 'Staff',
                targetId: userId,
                changeData: data
            });

            return edu;
        } catch (error) {
            throw new Error('Eğitim eklenirken hata oluştu.');
        }
    }

    async updateStaffEducation(id: string, data: any, user: any) {
        const edu = await this.prisma.userEducation.findUnique({ where: { id } });
        if (!edu) throw new NotFoundException('Eğitim bilgisi bulunamadı');
        if (!this.isAdmin(user) && user.id !== edu.userId) throw new ForbiddenException('Yetkisiz işlem.');

        try {
            const updatedEdu = await this.prisma.userEducation.update({
                where: { id },
                data: {
                    schoolName: data.schoolName,
                    faculty: data.faculty,
                    department: data.department,
                    degree: data.degree,
                    graduationYear: data.graduationYear ? parseInt(data.graduationYear) : null,
                    startDate: data.startDate ? new Date(data.startDate) : null,
                    endDate: data.endDate ? new Date(data.endDate) : null
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Eğitimi Güncellendi',
                details: `Eğitim bilgisi güncellendi: ${updatedEdu.schoolName} - ${updatedEdu.department}`,
                targetType: 'Staff',
                targetId: edu.userId,
                changeData: data
            });

            return updatedEdu;
        } catch (error) {
            throw new Error('Eğitim güncellenirken hata oluştu.');
        }
    }

    async deleteStaffEducation(id: string, user: any, reason?: string) {
        const edu = await this.prisma.userEducation.findUnique({ where: { id } });
        if (!edu) throw new NotFoundException('Eğitim bilgisi bulunamadı');
        if (!this.isAdmin(user) && user.id !== edu.userId) throw new ForbiddenException('Yetkisiz işlem.');
        const finalReason = (reason || user?.reason || '').trim();
        if (!finalReason) throw new BadRequestException('Öğrenim kaydını silmek için gerekçe belirtilmesi zorunludur.');

        try {
            const updated = await this.prisma.userEducation.update({
                where: { id },
                data: {
                    isDeleted: true,
                    deletedAt: new Date(),
                    deletedById: user.id || user.sub,
                    deleteReason: finalReason,
                }
            });

            await this.auditLogService.createLog({ 
                user: user.displayName || user.username || 'System',
                action: 'Personel Öğrenimi Silindi (Kurtarılabilir)',
                details: `Öğrenim bilgisi silindi: ${edu.schoolName} - ${edu.department} — Gerekçe: ${finalReason}`,
                targetType: 'Staff',
                targetId: edu.userId
            });

            return updated;
        } catch (error) {
            throw new Error('Öğrenim silinirken hata oluştu.');
        }
    }

    async deleteStaff(id: string, user: any) {
        if (!this.isAdmin(user)) {
            throw new ForbiddenException('Personel silme işlemi için yetkiniz bulunmamaktadır.');
        }

        const staffUser = await this.prisma.user.findUnique({ where: { id } });
        if (!staffUser) throw new Error('Personel bulunamadı');

        try {
            await this.prisma.user.update({
                where: { id },
                data: {
                    isDeleted: true,
                    deletedAt: new Date(),
                    // deletedById: ... (Need context)
                    isActive: false // Also deactivate login
                }
            });

            // Log deletion
            await this.auditLogService.createLog({ 
                user: user?.displayName || user?.username || 'System',
                action: 'Personel Silindi',
                details: `Personel "${staffUser.displayName}" silindi (Çöp Kutusuna taşındı).`,
                targetType: 'Staff',
                targetId: id
            });

            return { success: true };
        } catch (error) {
            this.logger.error('Personel silinirken hata:', error);
            throw new Error('Personel silinemedi.');
        }
    }

    async getDeletedStaff() {
        // For Trash Page
        const users = await this.prisma.user.findMany({
            where: {
                isDeleted: true,
                // Optional: Filter only Audit staff if needed, but deleted staff is deleted staff.
                // Keeping it safe by filtering generic audit roles or dept if possible,
                // but usually trash shows all deleted items relevant to context.
                // Let's stick to same logic as getStaff but isDeleted: true
                OR: [
                    { department: 'Teftiş Kurulu' },
                    { department: 'İç Denetim' },
                    { roles: { some: { role: { code: { in: ['AUDIT_ADMIN', 'AUDIT_INSPECTOR', 'AUDIT_UNIT', 'ADMIN', 'AUDIT_VIEWER'] } } } } }
                ]
            },
            orderBy: { deletedAt: 'desc' },
            take: 200
        });

        return users.map(user => {
            const { passwordHash: _ph, failedLoginAttempts: _fla, lockedUntil: _lu, ...safeUser } = user as any;
            return {
                id: user.id,
                name: user.displayName || user.username,
                deletedAt: user.deletedAt,
                type: 'Personel',
                originalData: safeUser
            };
        });
    }

    async restoreStaff(id: string, user?: any) {
        if (user && !this.isAdmin(user)) {
            throw new ForbiddenException('Personel geri yükleme yetkisi yalnızca yöneticilere aittir.');
        }

        await this.prisma.user.update({
            where: { id },
            data: {
                isDeleted: false,
                deletedAt: null,
                isActive: true
            }
        });

        const actorName = user?.displayName || user?.username || 'System';
        await this.auditLogService.createLog({
            user: actorName,
            action: 'Personel Geri Yüklendi',
            details: `Personel ID: ${id} geri yüklendi.`,
            targetType: 'Staff',
            targetId: id
        });

        return { success: true };
    }

    async uploadStaffPhoto(file: any) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi');

        const rawName = path.basename(Buffer.from(file.originalname || 'avatar.png', 'latin1').toString('utf8'));
        const ext = path.extname(rawName).toLowerCase();
        const allowedExts = ['.png', '.jpg', '.jpeg', '.webp'];
        if (!allowedExts.includes(ext)) {
            throw new BadRequestException('Yalnızca PNG, JPG, JPEG veya WEBP formatında fotoğraf yüklenebilir.');
        }
        const safeBase = path.basename(rawName, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'avatar';
        const filename = `AVATAR_${Date.now()}_${safeBase}${ext}`;
        const uploadDir = path.resolve(process.cwd(), 'uploads', 'avatars');

        await fs.promises.mkdir(uploadDir, { recursive: true });

        const uploadPath = path.resolve(uploadDir, filename);
        if (!uploadPath.startsWith(uploadDir + path.sep)) {
            throw new BadRequestException('Geçersiz dosya yolu.');
        }
        await fs.promises.writeFile(uploadPath, file.buffer);

        return { url: `/uploads/avatars/${filename}`, filename };
    }

    // --- LEAVE MANAGEMENT ---

    async addStaffLeave(userId: string, data: any, user: any) {
        if (!this.isAdmin(user) && user.id !== userId) {
            throw new ForbiddenException('Yetkisiz işlem: Başka bir personelin izin bilgisini ekleyemezsiniz.');
        }

        const leave = await this.prisma.userLeave.create({
            data: {
                userId,
                type: data.type,
                startDate: new Date(data.startDate),
                endDate: new Date(data.endDate),
                status: data.status || 'Planlandı',
                description: data.description,
                proxyUserId: data.proxyUserId || null
            }
        });

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'System',
            action: 'PERSONEL_IZNI_EKLENDI',
            details: `Personele yeni izin eklendi: "${leave.type}"`,
            targetType: 'Staff',
            targetId: userId,
            changeData: JSON.stringify(data)
        });

        return leave;
    }

    async updateStaffLeave(id: string, data: any, user: any) {
        const leave = await this.prisma.userLeave.findUnique({ where: { id } });
        if (!leave) throw new NotFoundException('İzin bulunamadı');

        if (!this.isAdmin(user) && user.id !== leave.userId) {
            throw new ForbiddenException('Yetkisiz işlem.');
        }

        const updated = await this.prisma.userLeave.update({
            where: { id },
            data: {
                type: data.type,
                startDate: data.startDate ? new Date(data.startDate) : undefined,
                endDate: data.endDate ? new Date(data.endDate) : undefined,
                status: data.status,
                description: data.description,
                proxyUserId: data.proxyUserId,
                ...(data.managerNote !== undefined ? { managerNote: data.managerNote } : {})
            }
        });

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'System',
            action: 'PERSONEL_IZNI_GUNCELLESTI',
            details: `Personel izin kaydı güncellendi: "${updated.type}" (${updated.status})`,
            targetType: 'Staff',
            targetId: leave.userId,
            changeData: JSON.stringify(data)
        });

        // Yönetici onay veya reddi verdiğinde izin sahibi personele anında bildirim gönder
        if (this.notificationService && data.status && data.status !== leave.status && leave.userId !== user?.id) {
            try {
                const isApproved = data.status === 'Onaylandı';
                await this.notificationService.create({
                    userId: leave.userId,
                    title: isApproved ? 'İzin Talebiniz Onaylandı' : 'İzin Talebiniz Güncellendi / Reddedildi',
                    description: `"${updated.type}" izin talebiniz ${user?.displayName || user?.username || 'Yönetici'} tarafından "${updated.status}" olarak güncellendi.${data.managerNote ? ` Not: ${data.managerNote}` : ''}`,
                    type: isApproved ? 'success' : 'warning',
                    category: 'İZİN',
                    link: '/audit/profile',
                    module: 'audit',
                });
            } catch (err) {
                this.logger.warn('İzin güncelleme bildirimi gönderilemedi:', err);
            }
        }

        return updated;
    }

    async deleteStaffLeave(id: string, user: any, reason?: string) {
        const leave = await this.prisma.userLeave.findUnique({ where: { id } });
        if (!leave) throw new NotFoundException('İzin bulunamadı');

        if (!this.isAdmin(user) && user.id !== leave.userId) {
            throw new ForbiddenException('İzin silme işlemi için yetkiniz bulunmamaktadır.');
        }

        const finalReason = (reason || user?.reason || '').trim();
        if (!finalReason) throw new BadRequestException('İzin kaydını silmek için gerekçe belirtilmesi zorunludur.');

        const deleted = await this.prisma.userLeave.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedById: user.id || user.sub,
                deleteReason: finalReason,
            }
        });

        await this.auditLogService.createLog({
            user: user?.displayName || user?.username || 'System',
            action: 'PERSONEL_IZNI_SILINDI',
            details: `Personel izin kaydı silindi (Kurtarılabilir): "${leave.type}" — Gerekçe: ${finalReason}`,
            targetType: 'Staff',
            targetId: leave.userId
        });

        return deleted;
    }
}