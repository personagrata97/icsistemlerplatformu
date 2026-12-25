import { SIFRE } from './session-policy';
import { HesapService, sifreKusuru } from './hesap.service';

describe('Yerel hesap', () => {
    it('şifre kuralı', () => {
        expect(sifreKusuru('mavi-deniz-1453', 'ayse')).toBeNull();
        for (const [sifre, neden] of [['kisa1', 'en az 12'], ['yalnizcaharfler', 'rakam'], ['123456789012', 'harf'], ['aaaaaaaaaaa1', 'altı'], ['ayse-sifresi-99', 'kullanıcı adınızı'], [`${'ğ'.repeat(40)}abcdef1`, 'çok uzun']]) expect(sifreKusuru(sifre, 'ayse')).toContain(neden);
    });
    it('geçici şifre kurala uyar, süreli ve her seferinde başkadır; açık oturumlar kapanır', async () => {
        const prisma: any = { user: { update: jest.fn() }, userSession: { deleteMany: jest.fn(async () => ({ count: 1 })) } }, servis = new HesapService(prisma, {} as any);
        const [a, b] = [await servis.geciciSifreVer('u1'), await servis.geciciSifreVer('u1')];
        expect(a).not.toBe(b);
        expect(sifreKusuru(a, 'ayse')).toBeNull();
        const { data } = prisma.user.update.mock.calls[0][0];
        expect(data.isAdUser).toBe(false);
        expect(data.passwordHash).not.toContain(a);
        expect(data.geciciSifreBitis.getTime() - Date.now()).toBeGreaterThan((SIFRE.geciciSaat - 1) * 3600_000);
        expect(prisma.userSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    });
    it('yeni şifre eskisiyle aynı olamaz; kişinin öteki oturumları kapanır, kendisininki kalır', async () => {
        const prisma: any = { user: { update: jest.fn() }, userSession: { deleteMany: jest.fn(async () => ({ count: 1 })) } }, servis = new HesapService(prisma, { createLog: jest.fn() } as any), ben = { id: 'u1', username: 'ayse', oturumId: 'o1' };
        await expect(servis.sifreYaz(ben, 'mavi-deniz-1453', 'mavi-deniz-1453')).rejects.toThrow('farklı');
        await servis.sifreYaz(ben, 'eski', 'mavi-deniz-1453');
        expect(prisma.user.update.mock.calls[0][0].data.geciciSifreBitis).toBeNull();
        expect(prisma.userSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1', id: { not: 'o1' } } });
    });
});
