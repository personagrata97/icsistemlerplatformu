import { PermissionsGuard } from './permissions.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';

describe('PermissionsGuard', () => {
    let guard: PermissionsGuard;
    let reflector: Reflector;
    let auditLogService: any;

    beforeEach(() => {
        reflector = new Reflector();
        auditLogService = {
            createLog: jest.fn().mockResolvedValue(true),
        };
        guard = new PermissionsGuard(reflector, auditLogService);
    });

    const createMockContext = (user: any): ExecutionContext => {
        return {
            getHandler: jest.fn(),
            getClass: jest.fn(),
            switchToHttp: () => ({
                getRequest: () => ({
                    user,
                    url: '/api/v1/protected-resource',
                    method: 'GET',
                    ip: '127.0.0.1',
                    headers: { 'user-agent': 'Jest-Test-Agent' },
                }),
            }),
        } as any;
    };

    it('should allow access if @Public() metadata is present', async () => {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
        const context = createMockContext(null);

        const canActivate = await guard.canActivate(context);
        expect(canActivate).toBe(true);
    });

    it('should allow GOD MODE and log AUDIT_LOG when ADMIN bypasses permission check', async () => {
        jest.spyOn(reflector, 'getAllAndOverride')
            .mockReturnValueOnce(false) // isPublic
            .mockReturnValueOnce([{ module: 'AUDIT', action: 'DELETE' }]); // requiredPermissions

        const adminUser = {
            id: 'admin-123',
            username: 'selim_admin',
            roles: ['ADMIN'],
            permissions: [],
        };
        const context = createMockContext(adminUser);

        const canActivate = await guard.canActivate(context);

        expect(canActivate).toBe(true);
        expect(auditLogService.createLog).toHaveBeenCalledWith(
            expect.objectContaining({
                action: 'AYRICALIKLI_ERISIM_BYPASS',
            })
        );
    });

    it('should throw ForbiddenException if user lacks required permissions', async () => {
        jest.spyOn(reflector, 'getAllAndOverride')
            .mockReturnValueOnce(false) // isPublic
            .mockReturnValueOnce([{ module: 'SETTINGS', action: 'DELETE' }]); // requiredPermissions

        const standardUser = {
            id: 'user-456',
            username: 'stan_user',
            roles: ['AUDITOR'],
            permissions: [{ module: 'AUDIT', action: 'READ' }],
        };
        const context = createMockContext(standardUser);

        await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('should NOT allow AUDIT_ADMIN to bypass non-AUDIT permissions (cross-module SoD)', async () => {
        jest.spyOn(reflector, 'getAllAndOverride')
            .mockReturnValueOnce(false) // isPublic
            .mockReturnValueOnce([{ module: 'RISK', action: 'EDIT' }]); // requiredPermissions

        const auditAdminUser = {
            id: 'audit-admin-789',
            username: 'gozetmen',
            roles: ['AUDIT_ADMIN'],
            permissions: [{ module: 'AUDIT', action: 'VIEW' }, { module: 'AUDIT', action: 'APPROVE' }],
        };
        const context = createMockContext(auditAdminUser);

        await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    describe('birim kullanıcısı', () => {
        const birim = { id: 'b1', roles: ['AUDIT_UNIT'], permissions: [{ module: 'AUDIT', action: 'VIEW' }] };
        const meta = (acik: boolean, yetki?: any) => jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: any) =>
            (key === 'birimeAcik' ? acik : key === 'permissions' ? yetki : undefined) as any);

        it('yetki kodu tutsa bile kendisine açılmamış uca erişemez', async () => {
            meta(false, [{ module: 'AUDIT', action: 'VIEW' }]);
            await expect(guard.canActivate(createMockContext(birim))).rejects.toThrow(ForbiddenException);
        });
        it('yetki istemeyen ama açılmamış uca da erişemez', async () => {
            meta(false);
            await expect(guard.canActivate(createMockContext(birim))).rejects.toThrow(ForbiddenException);
        });
        it('kendisine açılan uca yetkisi ölçüsünde erişir', async () => {
            meta(true, [{ module: 'AUDIT', action: 'VIEW' }]);
            await expect(guard.canActivate(createMockContext(birim))).resolves.toBe(true);
            meta(true, [{ module: 'AUDIT', action: 'EDIT' }]);
            await expect(guard.canActivate(createMockContext(birim))).rejects.toThrow(ForbiddenException);
        });
        it('başka görevi de olan kullanıcı birim kısıtına girmez', async () => {
            meta(false, [{ module: 'AUDIT', action: 'VIEW' }]);
            await expect(guard.canActivate(createMockContext({ ...birim, roles: ['AUDIT_UNIT', 'AUDIT_INSPECTOR'] }))).resolves.toBe(true);
        });
    });
});
