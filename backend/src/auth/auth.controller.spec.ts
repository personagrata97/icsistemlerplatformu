import { AuthController } from './auth.controller';

describe('giriş ve çıkış uçları', () => {
    const user = { id: 'u1', username: 'ayse', displayName: 'Ayşe', email: null, department: null, birimler: [], roles: [], roleNames: [], permissions: [] };
    const servis: any = { girisYap: jest.fn().mockResolvedValue(user), cikisYap: jest.fn() };
    const oturumlar: any = { ac: jest.fn().mockResolvedValue('anahtar'), kapat: jest.fn(), anahtarlaKapat: jest.fn() };
    const res: any = { cookie: jest.fn(), clearCookie: jest.fn() };
    const uc = new AuthController(servis, oturumlar, {} as any);

    it('anahtar yalnızca betiklerin okuyamadığı çerezde gider, yanıtta yer almaz; önceki oturum kapanır', async () => {
        const eski = 'e'.repeat(43);
        const yanit = await uc.login({ username: 'ayse', password: 'x' }, { ip: '10.0.0.1', headers: { cookie: `pharos_oturum=${eski}` } } as any, res);
        expect(JSON.stringify(yanit)).not.toContain('anahtar');
        expect(res.cookie).toHaveBeenCalledWith('pharos_oturum', 'anahtar', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
        expect(oturumlar.anahtarlaKapat).toHaveBeenCalledWith(eski);
    });

    it('çıkışta yalnızca kullanılan oturum kapanır', async () => {
        await uc.logout({ user: { ...user, oturumId: 'o1' } }, res);
        expect(oturumlar.kapat).toHaveBeenCalledWith('o1');
        expect(res.clearCookie).toHaveBeenCalled();
    });
});
