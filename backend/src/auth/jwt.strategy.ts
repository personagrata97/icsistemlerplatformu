import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { jwtConstants } from './jwt.constants';
import { UserService } from './user.service';

export interface JwtPayload {
    sub: string;        // User ID
    username: string;
    roles: string[];
    permissions: { module: string; action: string; scope: string }[];
    iat?: number;
    exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    private readonly logger = new Logger(JwtStrategy.name);

    constructor(private userService: UserService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: jwtConstants.secret,
            passReqToCallback: true
        });
    }

    async validate(req: any, payload: JwtPayload) {
        // Token'daki user hala aktif mi kontrol et
        const user = await this.userService.findById(payload.sub);

        if (!user || !user.isActive || (user as any).isDeleted) {
            this.logger.error('JWT_STRATEGY_ERROR: User not found, deleted or inactive', { sub: payload.sub });
            throw new UnauthorizedException('Kullanıcı bulunamadı veya deaktif edilmiş.');
        }

        // Flatten Roles and Permissions from DB User (Source of Truth) — exclude soft-deleted roles
        const activeUserRoles = (user.roles || []).filter(ur => ur.role && !(ur.role as any).isDeleted);
        const roles = activeUserRoles.map(ur => ur.role.code);

        const scopeRank: Record<string, number> = { OWN: 1, DEPARTMENT: 2, ALL: 3 };
        const permissionsMap = new Map<string, any>();
        activeUserRoles.forEach(ur => {
            ur.role.permissions.forEach(rp => {
                const key = `${rp.permission.module}:${rp.permission.action}`;
                const existing = permissionsMap.get(key);
                const incomingRank = scopeRank[rp.scope || 'ALL'] || 3;
                const existingRank = existing ? (scopeRank[existing.scope || 'ALL'] || 3) : 0;
                if (!existing || incomingRank > existingRank) {
                    permissionsMap.set(key, {
                        module: rp.permission.module,
                        action: rp.permission.action,
                        scope: rp.scope || 'ALL'
                    });
                }
            });
        });
        const permissions = Array.from(permissionsMap.values());

        return {
            id: payload.sub,
            userId: payload.sub, // Added for compatibility with controllers using req.user.userId
            username: user.username,
            displayName: user.displayName,
            email: user.email,
            roles: roles,
            roleNames: activeUserRoles.map(ur => ur.role.name),
            permissions: permissions,
            department: user.department,
            ipAddress: req?.ip || req?.connection?.remoteAddress || '127.0.0.1',
        };
    }
}
