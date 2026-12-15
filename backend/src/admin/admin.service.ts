import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../audit/audit-log.service';

@Injectable()
export class AdminService {
    private get db(): any { return this.prisma; }

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService
    ) { }

    // ROLES
    async getAllRoles() {
        return this.db.role.findMany({
            where: { isDeleted: false },
            include: {
                permissions: {
                    include: {
                        permission: true
                    }
                }
            },
            orderBy: { name: 'asc' }
        });
    }

    async getDeletedRoles() {
        return this.db.role.findMany({
            where: { isDeleted: true },
            include: {
                permissions: {
                    include: {
                        permission: true
                    }
                }
            },
            orderBy: { deletedAt: 'desc' }
        });
    }

    async createRole(data: { code: string; name: string; description?: string }, user?: any) {
        const normalizedCode = (data.code || '').trim().toUpperCase();
        const normalizedName = (data.name || '').trim();
        if (!normalizedCode || !normalizedName) {
            throw new BadRequestException('Rol kodu ve rol adı zorunludur.');
        }

        const existing = await this.db.role.findFirst({
            where: {
                OR: [
                    { code: normalizedCode },
                    { name: normalizedName }
                ]
            }
        });
        if (existing) {
            throw new BadRequestException(
                existing.isDeleted
                    ? `"${existing.name}" (${existing.code}) rolü Geri Dönüşüm Kutusunda mevcuttur. Yeni oluşturmak yerine geri yükleyebilirsiniz.`
                    : `"${existing.name}" (${existing.code}) adında veya kodunda bir rol zaten mevcut.`
            );
        }

        const role = await this.db.role.create({
            data: {
                code: normalizedCode,
                name: normalizedName,
                description: data.description?.trim() || '',
                isSystem: false,
                isDeleted: false
            },
            include: {
                permissions: {
                    include: {
                        permission: true
                    }
                }
            }
        });

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';
        await this.auditLogService.createLog({
            user: performerName,
            action: 'ROL_OLUSTURULDU',
            details: `Yeni rol oluşturuldu: ${role.name} (${role.code})`,
            targetType: 'Role',
            targetId: role.id
        });

        return role;
    }

    async getRoleById(id: string) {
        return this.db.role.findUnique({
            where: { id },
            include: {
                permissions: {
                    include: {
                        permission: true
                    }
                }
            }
        });
    }

    async deleteRole(id: string, user?: any, reason?: string) {
        const role = await this.db.role.findUnique({ where: { id } });
        if (!role) throw new NotFoundException('Rol bulunamadı');
        if (role.isSystem) throw new BadRequestException('Sistem rolleri silinemez');

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';

        // Soft-delete role instead of hard delete (prevents data corruption and enables auditability & recovery)
        const result = await this.db.role.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedBy: performerName
            }
        });

        await this.auditLogService.createLog({
            user: performerName,
            action: 'ROL_SILINDI',
            details: `"${role.name}" (${role.code}) rolü silindi (Geri Dönüşüm Kutusuna Taşındı). ${reason ? `Gerekçe: ${reason}` : ''}`,
            targetType: 'Role',
            targetId: id
        });

        return result;
    }

    async restoreRole(id: string, user?: any) {
        const role = await this.db.role.findUnique({ where: { id } });
        if (!role) throw new NotFoundException('Rol bulunamadı');
        if (!role.isDeleted) throw new BadRequestException('Bu rol zaten aktif durumda');

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';

        const result = await this.db.role.update({
            where: { id },
            data: {
                isDeleted: false,
                deletedAt: null,
                deletedBy: null
            },
            include: {
                permissions: {
                    include: {
                        permission: true
                    }
                }
            }
        });

        await this.auditLogService.createLog({
            user: performerName,
            action: 'ROL_GERI_YUKLENDI',
            details: `"${role.name}" (${role.code}) rolü Geri Dönüşüm Kutusundan başarıyla geri yüklendi ve aktif hale getirildi.`,
            targetType: 'Role',
            targetId: id
        });

        return result;
    }

    async updateRolePermissions(roleId: string, permissions: { permissionId: string; scope: string }[], user?: any) {
        const role = await this.prisma.role.findUnique({ where: { id: roleId } });
        if (!role) throw new NotFoundException('Rol bulunamadı');

        const safePermissions = Array.isArray(permissions) ? permissions : [];

        // Sistem ADMIN rolünün tam yetkisinin boşaltılmasını engelle (Sistem kilitlenme koruması)
        if (role.code === 'ADMIN' && safePermissions.length === 0) {
            throw new BadRequestException('Sistem Yöneticisi (ADMIN) rolünün tüm yetkileri kaldırılamaz.');
        }

        const result = await this.prisma.$transaction(async (tx) => {
            await tx.rolePermission.deleteMany({
                where: { roleId }
            });

            if (safePermissions.length === 0) {
                return { count: 0 };
            }

            return tx.rolePermission.createMany({
                data: safePermissions.map(p => ({
                    roleId,
                    permissionId: p.permissionId,
                    scope: p.scope || 'ALL'
                }))
            });
        });

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';
        await this.auditLogService.createLog({
            user: performerName,
            action: 'ROL_YETKILERI_GUNCELLENDI',
            details: `"${role?.name || roleId}" rolüne ait yetkiler güncellendi. Toplam ${safePermissions.length} yetki atandı.`,
            targetType: 'Role',
            targetId: roleId,
            changeData: JSON.stringify(safePermissions)
        });

        return result;
    }

    // PERMISSIONS
    async getAllPermissions() {
        return this.prisma.permission.findMany({
            orderBy: [{ module: 'asc' }, { action: 'asc' }]
        });
    }

    // USERS
    async getAllUsers() {
        return this.prisma.user.findMany({
            where: {
                isDeleted: false,
                isActive: true
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                department: true,
                title: true,
                isActive: true,
                roles: {
                    include: {
                        role: true
                    }
                }
            },
            orderBy: { displayName: 'asc' }
        });
    }

    async updateUserRoles(userId: string, roleIds: string[], user?: any) {
        const targetUser = await this.prisma.user.findUnique({
            where: { id: userId },
            include: { roles: { include: { role: true } } },
        });
        if (!targetUser) throw new NotFoundException('Kullanıcı bulunamadı');

        const safeRoleIds = Array.isArray(roleIds) ? Array.from(new Set(roleIds)) : [];
        const newRoles = await this.prisma.role.findMany({
            where: { id: { in: safeRoleIds }, isDeleted: false },
            select: { id: true, code: true, name: true },
        });
        if (newRoles.length !== safeRoleIds.length) {
            throw new BadRequestException('Geçersiz veya silinmiş rol kimliği (roleId) tespit edildi.');
        }

        const targetHadAdmin = targetUser.roles.some((ur) => ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN'].includes(ur.role.code));
        const targetWillHaveAdmin = newRoles.some((r) => ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN'].includes(r.code));
        const actorId = user?.id || user?.userId || user?.sub;

        // Kendi yöneticilik yetkisini yanlışlıkla kaldırmasını engelle
        if (actorId && actorId === userId && targetHadAdmin && !targetWillHaveAdmin) {
            throw new ForbiddenException('Kendi Sistem Yöneticisi yetkinizi kaldıramazsınız (Oturum kilitlenme koruması).');
        }

        // Sistemdeki son aktif ADMIN kullanıcısının yetkisinin alınmasını engelle
        if (targetHadAdmin && !targetWillHaveAdmin) {
            const otherActiveAdmins = await this.prisma.userRole.count({
                where: {
                    userId: { not: userId },
                    user: { isActive: true, isDeleted: false },
                    role: { code: { in: ['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN'] }, isDeleted: false },
                },
            });
            if (otherActiveAdmins === 0) {
                throw new BadRequestException('Sistemde en az bir aktif Sistem Yöneticisi bulunmalıdır.');
            }
        }

        const result = await this.prisma.$transaction(async (tx) => {
            await tx.userRole.deleteMany({
                where: { userId }
            });

            if (safeRoleIds.length === 0) {
                return { count: 0 };
            }

            return tx.userRole.createMany({
                data: newRoles.map(r => ({
                    userId,
                    roleId: r.id
                }))
            });
        });

        const roleNames = newRoles.map(r => r.name).join(', ');

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';
        await this.auditLogService.createLog({
            user: performerName,
            action: 'KULLANICI_ROLLERINI_GUNCELLE',
            details: `"${targetUser.displayName || targetUser.username || userId}" kullanıcısının rolleri güncellendi. Yeni Roller: ${roleNames || 'Hiçbiri'}`,
            targetType: 'User',
            targetId: userId,
            changeData: JSON.stringify(safeRoleIds)
        });

        return result;
    }
}
