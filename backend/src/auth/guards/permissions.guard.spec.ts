import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { HAZIR_ROLLER, ROL, YETKILER } from '../permission-catalog';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
    const reflector = new Reflector();
    const guard = new PermissionsGuard(reflector);
    const istek = (user: any) => ({
        getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;
    const uc = (meta: { isPublic?: boolean; permissions?: string[]; oturumYeterli?: boolean; birimeAcik?: boolean }) =>
        jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((k: any) => (meta as any)[k]);

    it('herkese açık uca oturumsuz erişilir', () => {
        uc({ isPublic: true });
        expect(guard.canActivate(istek(undefined))).toBe(true);
    });
    it('oturumu olmayan, korunan uca erişemez', () => {
        uc({ permissions: ['AUDIT:VIEW'] });
        expect(() => guard.canActivate(istek(undefined))).toThrow(ForbiddenException);
    });
    it('yetkisi tanımlanmamış uç kimseye açılmaz', () => {
        uc({});
        for (const r of HAZIR_ROLLER) expect(() => guard.canActivate(istek(rolKullanicisi(r.kod)))).toThrow(ForbiddenException);
    });
    it('sistem yöneticisi, yönetim yetkileri dışındaki hiçbir uca erişemez', () => {
        for (const y of YETKILER) {
            uc({ permissions: [y.kod] });
            const dene = () => guard.canActivate(istek(rolKullanicisi(ROL.SISTEM_YONETICISI)));
            if (y.modul === 'ADMIN') expect(dene()).toBe(true);
            else expect(dene).toThrow(ForbiddenException);
        }
    });
    it('eksik yetkiyi mesajda adıyla söyler', () => {
        uc({ permissions: ['AUDIT:FINDING_APPROVE'] });
        expect(() => guard.canActivate(istek(rolKullanicisi(ROL.MUFETTIS)))).toThrow('Bulguyu onaylama');
    });
    it('sayılan yetkilerden biri yeterlidir', () => {
        uc({ permissions: ['RISK:VIEW', 'AUDIT:VIEW'] });
        expect(guard.canActivate(istek(rolKullanicisi(ROL.MUFETTIS)))).toBe(true);
    });

    describe('birim kullanıcısı', () => {
        const birim = rolKullanicisi(ROL.BIRIM);
        it('kendisine açılmamış uca, yetkisi tutsa da ortak uç da olsa erişemez', () => {
            uc({ permissions: ['AUDIT:UNIT_RESPOND'] });
            expect(() => guard.canActivate(istek(birim))).toThrow('birim kullanıcılarına kapalıdır');
            uc({ oturumYeterli: true });
            expect(() => guard.canActivate(istek(birim))).toThrow(ForbiddenException);
        });
        it('kendisine açılan uca yetkisi ölçüsünde erişir', () => {
            uc({ birimeAcik: true, permissions: ['AUDIT:UNIT_RESPOND'] });
            expect(guard.canActivate(istek(birim))).toBe(true);
            uc({ birimeAcik: true, permissions: ['AUDIT:EDIT'] });
            expect(() => guard.canActivate(istek(birim))).toThrow(ForbiddenException);
        });
        it('başka görevi de olan kullanıcı birim kısıtına girmez', () => {
            uc({ permissions: ['AUDIT:VIEW'] });
            const cift = { ...birim, permissions: [...birim.permissions, ...rolKullanicisi(ROL.MUFETTIS).permissions] };
            expect(guard.canActivate(istek(cift))).toBe(true);
        });
    });
});
