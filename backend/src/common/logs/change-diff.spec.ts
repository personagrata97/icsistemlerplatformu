import { degisenAlanlar, degisiklikMetni, kayitAdi, kayitIcerigi } from './change-diff';

describe('Değişiklik kaydı', () => {
    it('yalnızca değişen alanların önceki ve yeni değerini verir', () => {
        const once = { id: '1', risk: 'Orta', title: 'A', updated_at: new Date(0), supervisorId: null };
        const sonra = { ...once, risk: 'Yüksek', updated_at: new Date(), supervisorId: 'u2' };
        expect(degisenAlanlar('Finding', once, sonra)).toEqual({ risk: { old: 'Orta', new: 'Yüksek' }, supervisorId: { old: null, new: 'u2' } });
    });

    it('yanıtta dönmeyen alan gönderilen veriden okunur', () => {
        expect(degisenAlanlar('Finding', { id: '1', status: 'Taslak' }, { id: '1' }, { status: 'Açık' })).toEqual({ status: { old: 'Taslak', new: 'Açık' } });
    });

    it('son giriş zamanı gibi teknik alanlar değişiklik sayılmaz', () => {
        expect(degisenAlanlar('User', { lastLoginAt: null, failedLoginAttempts: 0 }, { lastLoginAt: new Date(), failedLoginAttempts: 1 })).toEqual({});
    });

    it('kimlik, telefon, IBAN ve parola değerleri yazılmaz; JSON metninin içindekiler de', () => {
        const metin = JSON.stringify(kayitIcerigi('User', { displayName: 'Ayşe', passwordHash: 'x1', phoneNumber: '0555', devralanTckn: '123', aliciIban: 'TR1', ek: '{"tckn":"98765"}' }));
        for (const gizli of ['x1', '0555', '123', 'TR1', '98765']) expect(metin).not.toContain(gizli);
        expect(metin).toContain('Ayşe');
    });

    it('etik kayıtlarının içeriği hiç yazılmaz', () => {
        expect(kayitIcerigi('EthicsReport', { description: 'olay', trackingCode: 'ETK-1' })).toEqual({ description: '***', trackingCode: '***' });
        expect(kayitAdi('EthicsReport', { title: 'olay' })).toBe('');
    });

    it('çok uzun değişiklikler geçerli JSON olarak kısaltılır', () => {
        const cok = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`alan${i}`, 'x'.repeat(400)]));
        const metin = degisiklikMetni(cok)!;
        expect(metin.length).toBeLessThan(13_500);
        expect(JSON.parse(metin)._diger).toMatch(/alan daha/);
    });
});
