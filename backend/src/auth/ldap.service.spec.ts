const bind = jest.fn(), search = jest.fn(), unbind = jest.fn().mockResolvedValue(undefined), kurulan: any[] = [];
jest.mock('ldapts', () => ({ ...jest.requireActual('ldapts'), Client: jest.fn().mockImplementation((ayar: any) => { kurulan.push(ayar); return { bind, search, unbind }; }) }));
import { dizinAyari, LdapService } from './ldap.service';

const ORTAM = { LDAP_ENABLED: 'true', LDAP_URL: 'ldaps://dc1.kurum.local, ldaps://dc2.kurum.local', LDAP_DOMAIN: 'kurum.local', LDAP_BIND_DN: 'okuma@kurum.local', LDAP_BIND_PASSWORD: 'x' };
const red = (kod: string) => Object.assign(new Error(`80090308: LdapErr: DSID-0C09044E, comment: AcceptSecurityContext error, data ${kod}, v2580`), { code: 49 });

describe('şirket hesabı', () => {
    const eski = { ...process.env };
    let servis: LdapService;
    beforeEach(async () => {
        jest.clearAllMocks(); kurulan.length = 0; bind.mockResolvedValue(undefined);
        Object.assign(process.env, ORTAM); search.mockReset().mockResolvedValue({ searchEntries: [] });
        servis = new LdapService();
        jest.spyOn((servis as any).logger, 'error').mockImplementation();
        servis.onModuleInit();
        await new Promise(r => setImmediate(r));
        bind.mockClear(); unbind.mockClear(); kurulan.length = 0;
    });
    afterAll(() => { process.env = eski; });

    it('eksik ya da şifresiz bağlantı ayarıyla başlamaz', () => {
        expect(dizinAyari({ LDAP_ENABLED: 'false' })).toBeNull();
        expect(() => dizinAyari({ LDAP_ENABLED: 'true', LDAP_URL: 'ldaps://dc' })).toThrow('LDAP_DOMAIN tanımlı değil');
        expect(() => dizinAyari({ ...ORTAM, LDAP_URL: 'ldaps://dc1, ldap://dc2' })).toThrow('yalnızca ldaps://');
        expect(() => dizinAyari({ ...ORTAM, LDAP_BIND_PASSWORD: '' })).toThrow('birlikte');
        expect(() => dizinAyari({ ...ORTAM, LDAP_CA_CERT_PATH: '/yok.pem' })).toThrow('okunamadı');
        expect(dizinAyari(ORTAM)).toMatchObject({ kok: 'DC=kurum,DC=local', adresler: ['ldaps://dc1.kurum.local', 'ldaps://dc2.kurum.local'] });
    });

    it('boş şifre ve geçersiz kullanıcı adı dizine hiç gönderilmez', async () => {
        for (const [ad, sifre] of [['ayse', ''], ['ayse', '   '], ['', 'x'], ['a*', 'x'], ['KURUM\\ayse', 'x'], ['ayse@baska.com', 'x']]) expect(await servis.authenticate(ad, sifre)).toBe('HATALI');
        expect(bind).not.toHaveBeenCalled();
    });

    it('yanlış dizin kökü ve okuma hesabı sunucu kaydına açıkça yazılır', async () => {
        const hata = (servis as any).logger.error as jest.Mock;
        search.mockRejectedValue(Object.assign(new Error('No such object'), { code: 32 }));
        await expect(servis.kapaliHesaplar()).rejects.toThrow();
        expect(hata.mock.calls[0][0]).toContain('LDAP_BASE_DN');
        bind.mockRejectedValue(red('52e'));
        await expect(servis.kapaliHesaplar()).rejects.toThrow();
        expect(hata.mock.calls.at(-1)[0]).toContain('LDAP_BIND_DN');
    });

    it('sertifikayı doğrular, kullanıcı adını şirket alan adıyla gönderir', async () => {
        expect(await servis.authenticate('ayse', 'dogru')).toBe('DOGRU');
        expect(bind).toHaveBeenCalledWith('ayse@kurum.local', 'dogru');
        expect(kurulan[0].tlsOptions).toMatchObject({ rejectUnauthorized: true, minVersion: 'TLSv1.2' });
        expect(unbind).toHaveBeenCalled();
    });

    it.each([['52e', 'HATALI'], ['525', 'HATALI'], ['532', 'SIFRE_SURESI'], ['773', 'SIFRE_SURESI'], ['533', 'KAPALI'], ['701', 'KAPALI'], ['775', 'KILITLI'], ['530', 'KISITLI']])('dizinin %s yanıtı %s sayılır', async (kod, sonuc) => {
        bind.mockRejectedValue(red(kod));
        expect(await servis.authenticate('ayse', 'x')).toBe(sonuc);
        expect(kurulan).toHaveLength(1);
    });

    it('ilk sunucu yanıt vermezse ikinciye geçer, hiçbiri vermezse erişilemedi der', async () => {
        bind.mockRejectedValueOnce(new Error('ECONNREFUSED'));
        expect(await servis.authenticate('ayse', 'x')).toBe('DOGRU');
        expect(kurulan.map(k => k.url)).toEqual(['ldaps://dc1.kurum.local', 'ldaps://dc2.kurum.local']);
        bind.mockRejectedValue(new Error('ECONNREFUSED'));
        expect(await servis.authenticate('ayse', 'x')).toBe('ERISILEMEDI');
    });

    it('yeni kullanıcı adı dizinde aranır; dizine ulaşılamazsa kayıt engellenmez', async () => {
        search.mockResolvedValueOnce({ searchEntries: [] });
        await expect(servis.hesapAcikOlmali('ayşe')).rejects.toThrow('adlı bir hesap yok');
        search.mockResolvedValueOnce({ searchEntries: [{ userAccountControl: '514' }] });
        await expect(servis.hesapAcikOlmali('ayse')).rejects.toThrow('kapalı');
        search.mockResolvedValueOnce({ searchEntries: [{ userAccountControl: '512' }] });
        await expect(servis.hesapAcikOlmali('ayse')).resolves.toBeUndefined();
        search.mockRejectedValue(new Error('zaman aşımı'));
        await expect(servis.hesapAcikOlmali('ayse')).resolves.toBeUndefined();
        await expect(servis.kapaliHesaplar()).rejects.toThrow('zaman aşımı');
    });
});
