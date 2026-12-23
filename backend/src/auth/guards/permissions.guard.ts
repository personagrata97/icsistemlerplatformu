import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, PermissionRequirement } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { BIRIME_ACIK_KEY } from '../decorators/unit-access.decorator';
import { yalnizBirimMi } from '../unit-role';
import { AuditLogService } from '../../audit/audit-log.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
    private readonly logger = new Logger(PermissionsGuard.name);

    constructor(
        private reflector: Reflector,
        @Optional() private auditLogService?: AuditLogService
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        // Skip permission check for public routes
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) {
            return true;
        }

        const requiredPermissions = this.reflector.getAllAndOverride<PermissionRequirement[]>(
            PERMISSIONS_KEY,
            [context.getHandler(), context.getClass()]
        );

        const request = context.switchToHttp().getRequest();
        const { user } = request;

        // Birim kullanıcısı yalnızca kendisine açılan uçları kullanır (varsayılan: kapalı)
        if (yalnizBirimMi(user) && !this.reflector.getAllAndOverride<boolean>(BIRIME_ACIK_KEY, [context.getHandler(), context.getClass()])) {
            throw new ForbiddenException('Bu işlem birim kullanıcılarına kapalıdır.');
        }

        // Eğer belirli bir yetki gerekli değilse, geçiş izni ver
        if (!requiredPermissions || requiredPermissions.length === 0) {
            return true;
        }

        // Yönetici ayrıcalığı: Yalnızca platform geneli sistem yöneticileri (ADMIN, SUPER_ADMIN, SYSTEM_ADMIN) yetki kontrolünü geçer ve işlem loglanır.
        // Modül yöneticileri (AUDIT_ADMIN, RISK_ADMIN vb.) yalnızca kendi modül yetkileriyle işlem yapabilir (Yetki Ayrılığı / SoD).
        if (user && user.roles && (user.roles.includes('ADMIN') || user.roles.includes('SUPER_ADMIN') || user.roles.includes('SYSTEM_ADMIN'))) {
            const path = request.url || request.path || 'Bilinmeyen Uç Nokta';
            const userName = user.displayName || user.username || 'Sistem Yöneticisi';
            this.logger.warn(`[PRIVILEGED_ACCESS_BYPASS] Yönetici ayrıcalığıyla yetki geçişi: Kullanıcı: ${userName}, Uç: ${path}`);
            
            // Log privileged access bypass for compliance auditability
            this.auditLogService?.createLog({
                user: userName,
                action: 'AYRICALIKLI_ERISIM_BYPASS',
                details: `Yönetici ayrıcalığı ile yetki kontrolü doğrudan onaylandı. Uç Nokta: ${path}, Gerekli Yetkiler: ${requiredPermissions.map(p => `${p.module}:${p.action}`).join(', ')}`,
                targetType: 'SystemAccess',
                targetId: path
            })?.catch(err => this.logger.warn('Privileged access log kaydı başarısız:', err));

            return true;
        }

        if (!user || !user.permissions) {
            throw new ForbiddenException('Bu işlem için yetkiniz bulunmamaktadır.');
        }

        // IP Adresini Audit Log için user nesnesine ekle
        user.ipAddress = request.ip || request.connection?.remoteAddress || 'Bilinmiyor';

        const hasPermission = requiredPermissions.some(required =>
            user.permissions.some((userPerm: { module: string; action: string }) =>
                (userPerm.module === required.module || userPerm.module === 'ALL') &&
                (userPerm.action === required.action || userPerm.action === 'ALL')
            )
        );

        if (!hasPermission) {
            throw new ForbiddenException(
                `Bu işlem için gerekli yetki: ${requiredPermissions.map(p => `${p.module}:${p.action}`).join(', ')}`
            );
        }

        return true;
    }
}
