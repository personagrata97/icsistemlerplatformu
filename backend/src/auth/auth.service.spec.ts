import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { GIRIS } from './session-policy';

describe('giriş', () => {
    const passwordHash = bcrypt.hashSync('Dogru1234!', 4);
    let user: any; let prisma: any; let ldap: any; let bildirimler: any; let servis: AuthService;
    const kayitlar = () => prisma.auditLog.create.mock.calls.map(([{ data }]: any) => `${data.action} ${data.details}`);
    const giris = (password = 'Dogru1234!', username = 'ayse') => servis.girisYap({ username, password });

    beforeEach(() => {
        user = { id: 'u1', username: 'ayse', displayName: 'Ayşe', email: null, department: null, passwordHash, isActive: true, isDeleted: false, isAdUser: false, failedLoginAttempts: 0, lockedUntil: null, roles: [], sorumluBirimler: [], vekilBirimler: [] };
        prisma = {
            user: {
                findFirst: jest.fn(async ({ where }) => (where.username.in.includes('ayse') ? { ...user } : null)),
                update: jest.fn(async ({ data }) => {
                    const { failedLoginAttempts: f, ...diger } = data;
                    Object.assign(user, diger, f === undefined ? {} : { failedLoginAttempts: f?.increment ? user.failedLoginAttempts + f.increment : f });
                    return { ...user };
                }),
            },
            auditLog: { create: jest.fn().mockResolvedValue({}) },
        };
        ldap = { authenticate: jest.fn() };
        bildirimler = { notifyByPermission: jest.fn().mockResolvedValue(undefined) };
        servis = new AuthService(prisma, ldap, bildirimler);
    });

    it('doğru şifreyle girer; şifre özeti ekrana gitmez', async () => {
        user.failedLoginAttempts = 3;
        const sonuc = await giris('Dogru1234!', ' AYSE ');
        expect(sonuc).toMatchObject({ id: 'u1', permissions: [] });
        expect(sonuc).not.toHaveProperty('passwordHash');
        expect(user.failedLoginAttempts).toBe(0);
    });

    it('süresi dolmuş geçici şifreyle girilmez, süresi dolmamışsa şifre değiştirmeden ilerlenmez', async () => {
        user.geciciSifreBitis = new Date(Date.now() - 1000);
        await expect(giris()).rejects.toThrow('süresi dolmuş');
        user.geciciSifreBitis = new Date(Date.now() + 1000);
        expect((await giris()).sifreDegismeli).toBe(true);
    });

    it('şirket hesapları açıkken yerel hesabın her girişi denetleyenlere bildirilir; şirket hesabı yerel şifreyle giremez', async () => {
        ldap.etkin = true;
        await giris();
        expect(bildirimler.notifyByPermission).toHaveBeenCalledWith('ADMIN:LOG_VIEW', expect.objectContaining({ title: 'Yerel hesapla giriş yapıldı' }));
        user.isAdUser = true; ldap.authenticate.mockResolvedValue('HATALI');
        await expect(giris()).rejects.toThrow('hatalı.');
    });

    it('kullanıcının olup olmadığı, pasifliği ve silinmişliği yanıttan anlaşılmaz', async () => {
        const mesajlar = new Set<string>();
        const dene = async (...a: string[]) => { await giris(...(a as [])).catch(e => { expect(e).toBeInstanceOf(UnauthorizedException); mesajlar.add(e.message); }); };
        await dene('yanlis');
        await dene('yanlis', 'olmayan');
        user.isActive = false; await dene();
        user.isActive = true; user.isDeleted = true; await dene();
        user.isDeleted = false; user.passwordHash = null; await dene();
        expect([...mesajlar]).toEqual(['Kullanıcı adı ya da şifre hatalı.']);
    });

    it('her başarısız deneme kaydedilir; şifre ve kayıtlı olmayan ad açık yazılmaz', async () => {
        await giris('GizliSifre9!').catch(() => null);
        await giris('x', 'GizliSifre9!').catch(() => null);
        expect(kayitlar()).toEqual(['GIRIS_BASARISIZ Başarısız giriş denemesi: ayse.', 'GIRIS_BASARISIZ Başarısız giriş denemesi: kayıtlı olmayan ad: Giz***.']);
    });

    it('beşinci hatalı denemede kilitlenir, doğru şifre de kabul edilmez; süre dolunca sayım baştan başlar', async () => {
        for (let i = 1; i < GIRIS.hataliDeneme; i++) await expect(giris('yanlis')).rejects.toThrow('hatalı.');
        await expect(giris('yanlis')).rejects.toThrow('geçici olarak kilitlendi');
        await expect(giris()).rejects.toThrow('geçici olarak kilitlendi');
        user.lockedUntil = new Date(Date.now() - 1000);
        await expect(giris('yanlis')).rejects.toThrow('hatalı.');
        expect(user).toMatchObject({ failedLoginAttempts: 1, lockedUntil: null });
        await expect(giris()).resolves.toBeDefined();
    });

    it('dizin hesabında yerel kilit uygulanmaz, yerel şifre de geçmez', async () => {
        user.isAdUser = true;
        ldap.authenticate.mockResolvedValue('HATALI');
        for (let i = 0; i < 6; i++) await expect(giris()).rejects.toThrow('hatalı.');
        expect(user).toMatchObject({ failedLoginAttempts: 0, lockedUntil: null });
        ldap.authenticate.mockResolvedValue('DOGRU');
        await expect(giris('dizinSifresi')).resolves.toBeDefined();
    });

    it('şirket hesabı reddedilirse nedeni söylenir; dizine ulaşılamaması hatalı deneme sayılmaz', async () => {
        user.isAdUser = true;
        for (const [sonuc, ileti] of [['KAPALI', 'hesabınız kapalı'], ['KILITLI', 'kilitlendi'], ['SIFRE_SURESI', 'süresi dolmuş'], ['KISITLI', 'bu saatte']]) {
            ldap.authenticate.mockResolvedValue(sonuc);
            await expect(giris()).rejects.toThrow(ileti);
        }
        expect(kayitlar()[0]).toBe('GIRIS_BASARISIZ Başarısız giriş denemesi: ayse (şirket hesabı kapalı).');
        prisma.auditLog.create.mockClear();
        ldap.authenticate.mockResolvedValue('ERISILEMEDI');
        await expect(giris()).rejects.toMatchObject({ status: 503 });
        expect(kayitlar()).toEqual([]);
    });
});
