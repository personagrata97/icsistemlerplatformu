import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { YETKILER } from '../auth/permission-catalog';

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

    async deleteRole(id: string, user?: any, reason?: string) {
        const role = await this.db.role.findUnique({ where: { id } });
        if (!role) throw new NotFoundException('Rol bulunamadı');
        if (role.isSystem) throw new BadRequestException('Sistem rolleri silinemez');

        const gerekce = reason?.trim();
        if (!gerekce) throw new BadRequestException('Silme gerekçesini yazın.');

        const performerName = user?.displayName || user?.username || 'Sistem Yöneticisi';

        // Soft-delete role instead of hard delete (prevents data corruption and enables auditability & recovery)
        const result = await this.db.role.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                deletedBy: performerName,
                deleteReason: gerekce
            }
        });

        await this.auditLogService.createLog({
            user: performerName,
            action: 'ROL_SILINDI',
            details: `"${role.name}" (${role.code}) rolü silindi ve geri dönüşüm kutusuna taşındı. Gerekçe: ${gerekce}`,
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
                deletedBy: null,
                deleteReason: null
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
            details: `"${role.name}" (${role.code}) rolü geri dönüşüm kutusundan geri yüklendi.`,
            targetType: 'Role',
            targetId: id
        });

        return result;
    }

    async updateRolePermissions(roleId: string, permissions: { permissionId: string; scope: string }[], user?: any) {
        const role = await this.prisma.role.findUnique({ where: { id: roleId } });
        if (!role) throw new NotFoundException('Rol bulunamadı');

        const safePermissions = Array.isArray(permissions) ? permissions : [];

        const actorId = user?.id;
        const katalogdaki = await this.prisma.permission.findMany({ where: { id: { in: safePermissions.map(p => p.permissionId) } } });
        if (katalogdaki.length !== new Set(safePermissions.map(p => p.permissionId)).size) {
            throw new BadRequestException('Seçilen yetkilerden biri bulunamadı. Sayfayı yenileyip yeniden deneyin.');
        }
        if (safePermissions.some(p => p.scope && !['OWN', 'DEPARTMENT', 'ALL'].includes(p.scope))) {
            throw new BadRequestException('Yetki kapsamı geçersiz.');
        }
        if (actorId && await this.prisma.userRole.count({ where: { userId: actorId, roleId } })) {
            throw new ForbiddenException('Kendi rolünüzün yetkilerini değiştiremezsiniz. Değişikliği başka bir sistem yöneticisi yapmalıdır.');
        }
        const rolYonetimiKaliyor = katalogdaki.some(p => p.module === 'ADMIN' && p.action === 'ROLE_MANAGE');
        if (!rolYonetimiKaliyor && !(await this.baskaRolYoneticisiVar({ haricRolId: roleId }))) {
            throw new BadRequestException('Bu değişiklikten sonra rolleri yönetebilecek kimse kalmıyor. En az bir etkin kullanıcıda bu yetki bulunmalıdır.');
        }

        const onceki = await this.prisma.rolePermission.findMany({ where: { roleId }, include: { permission: true } });
        const KAPSAM_ADLARI: Record<string, string> = { ALL: 'tam erişim', DEPARTMENT: 'yalnızca kendi birimi', OWN: 'yalnızca kendi kayıtları' };
        const yetkiAdi = (p: { module: string; action: string; description?: string | null }, scope?: string | null) =>
            `${p.description || `${p.module}:${p.action}`} (${KAPSAM_ADLARI[scope || 'ALL']})`;
        const eskiYetkiler = onceki.map(p => yetkiAdi(p.permission, p.scope));
        const yeniYetkiler = safePermissions.map(p => yetkiAdi(katalogdaki.find(k => k.id === p.permissionId)!, p.scope));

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
            details: `"${role.name}" rolünün yetkileri güncellendi. Rolde ${safePermissions.length} yetki var.`,
            targetType: 'Role',
            targetId: roleId,
            changeData: {
                eklenenYetkiler: yeniYetkiler.filter(y => !eskiYetkiler.includes(y)),
                kaldirilanYetkiler: eskiYetkiler.filter(y => !yeniYetkiler.includes(y)),
            }
        });

        return result;
    }

    /** Verilen rol ya da kullanıcı dışında rolleri yönetebilecek etkin biri var mı? */
    private async baskaRolYoneticisiVar(haric: { haricRolId?: string; haricKullaniciId?: string }): Promise<boolean> {
        const sayi = await this.prisma.userRole.count({
            where: {
                user: { isActive: true, isDeleted: false },
                ...(haric.haricKullaniciId ? { userId: { not: haric.haricKullaniciId } } : {}),
                role: {
                    isDeleted: false,
                    ...(haric.haricRolId ? { id: { not: haric.haricRolId } } : {}),
                    permissions: { some: { permission: { module: 'ADMIN', action: 'ROLE_MANAGE' } } },
                },
            },
        });
        return sayi > 0;
    }

    /** Yetki matrisi, katalogdaki modül ve işlem sırasıyla */
    async getAllPermissions() {
        const kayitlar = await this.prisma.permission.findMany();
        return YETKILER.flatMap(y => {
            const kayit = kayitlar.find(k => k.module === y.modul && k.action === y.islem);
            return kayit ? [{ id: kayit.id, module: y.modul, moduleName: y.modulAdi, action: y.islem, description: y.ad }] : [];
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

        if (user?.id === userId) {
            throw new ForbiddenException('Kendi rollerinizi değiştiremezsiniz. Değişikliği başka bir sistem yöneticisi yapmalıdır.');
        }

        const rolYonetimiKaliyor = await this.prisma.rolePermission.count({
            where: { roleId: { in: safeRoleIds }, permission: { module: 'ADMIN', action: 'ROLE_MANAGE' } },
        });
        if (!rolYonetimiKaliyor && !(await this.baskaRolYoneticisiVar({ haricKullaniciId: userId }))) {
            throw new BadRequestException('Sistemde rolleri yönetebilecek en az bir etkin kullanıcı bulunmalıdır.');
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
            details: `"${targetUser.displayName || targetUser.username || userId}" kullanıcısının rolleri güncellendi. Yeni roller: ${roleNames || 'yok'}.`,
            targetType: 'User',
            targetId: userId,
            changeData: {
                verilenRoller: newRoles.filter(r => !targetUser.roles.some(e => e.roleId === r.id)).map(r => r.name),
                alinanRoller: targetUser.roles.filter(e => !safeRoleIds.includes(e.roleId)).map(e => e.role.name),
            }
        });

        return result;
    }
}
