import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { HAZIR_ROLLER, ROL, YETKILER } from '../permission-catalog';
import { OTURUM_YETERLI_KEY, PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { BIRIME_ACIK_KEY } from '../decorators/unit-access.decorator';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
    const guard = new PermissionsGuard(new Reflector());
    interface Isaret { isPublic?: boolean; permissions?: string[]; oturumYeterli?: boolean; birimeAcik?: boolean }
    let isaretler: { uc: object; sinif: object };
    const isaretli = (m: Isaret) => {
        const hedef = () => undefined;
        for (const [k, d] of Object.entries({ [IS_PUBLIC_KEY]: m.isPublic, [PERMISSIONS_KEY]: m.permissions, [OTURUM_YETERLI_KEY]: m.oturumYeterli, [BIRIME_ACIK_KEY]: m.birimeAcik })) if (d !== undefined) Reflect.defineMetadata(k, d, hedef);
        return hedef;
    };
    const uc = (m: Isaret, sinif: Isaret = {}) => { isaretler = { uc: isaretli(m), sinif: isaretli(sinif) }; };
    const istek = (user: any) => ({
        getHandler: () => isaretler.uc, getClass: () => isaretler.sinif, switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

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
    it('uçtaki işaret sınıfa konan kuralın önüne geçer', () => {
        uc({ oturumYeterli: true }, { permissions: ['ADMIN:ORG_MANAGE'] });
        expect(guard.canActivate(istek(rolKullanicisi(ROL.MUFETTIS)))).toBe(true);
        uc({ permissions: ['ADMIN:ORG_MANAGE'] }, { oturumYeterli: true });
        expect(() => guard.canActivate(istek(rolKullanicisi(ROL.MUFETTIS)))).toThrow(ForbiddenException);
        uc({}, { permissions: ['ADMIN:ORG_MANAGE'] });
        expect(() => guard.canActivate(istek(rolKullanicisi(ROL.MUFETTIS)))).toThrow(ForbiddenException);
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
