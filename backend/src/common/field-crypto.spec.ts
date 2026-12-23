import { gizliAnahtar } from './secret-keys';
import * as crypto from 'crypto';
import { anahtarliOzet, sifrele, sifreCoz, SIFRE_COZULEMEDI } from './field-crypto';

describe('Alan şifreleme', () => {
    it('şifreler, çözer; aynı metin her seferinde farklı yazılır', () => {
        expect(sifreCoz(sifrele('Çağrı: gizli'))).toBe('Çağrı: gizli');
        expect(sifrele('a')).not.toBe(sifrele('a'));
        expect(sifrele('')).toBeNull();
        expect(sifreCoz(null)).toBeNull();
    });

    it('değiştirilmiş veriyi çözmez', () => {
        const s = sifrele('metin')!;
        expect(sifreCoz(s.slice(0, -1) + (s.endsWith('0') ? '1' : '0'))).toBe(SIFRE_COZULEMEDI);
    });

    it('eski AES-256-CBC değeri okur; iki nokta içeren düz metne dokunmaz', () => {
        const iv = crypto.randomBytes(16);
        const c = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(gizliAnahtar('ENCRYPTION_KEY'), 'salt', 32), iv);
        expect(sifreCoz(`${iv.toString('hex')}:${c.update('eski', 'utf8', 'hex')}${c.final('hex')}`)).toBe('eski');
        expect(sifreCoz('Saat 14:30 toplantı')).toBe('Saat 14:30 toplantı');
    });

    it('özet amaca göre değişir', () => expect(anahtarliOzet('a', 'x')).not.toBe(anahtarliOzet('b', 'x')));
});
