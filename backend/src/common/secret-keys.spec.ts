import { readFileSync } from 'fs';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { anahtarHatalari } from './secret-keys';

const rastgele = () => randomBytes(64).toString('hex');
const tam = () => ({ JWT_SECRET: rastgele(), ENCRYPTION_KEY: rastgele(), LOG_SIGNING_KEY: rastgele() });
const sablon = (yol: string) => Object.fromEntries(readFileSync(join(__dirname, yol), 'utf8').split('\n')
    .map(s => /^(\w+)="?([^"]*)"?$/.exec(s.trim())).filter(Boolean).map(m => [m![1], m![2]]));

describe('gizli anahtarlar', () => {
    it('rastgele üç anahtarla uygulama başlar', () => expect(anahtarHatalari(tam())).toEqual([]));

    it('NODE_ENV ne olursa olsun eksik anahtar kabul edilmez', () => {
        for (const NODE_ENV of [undefined, 'development', 'production']) expect(anahtarHatalari({ NODE_ENV })).toHaveLength(3);
    });

    it.each(['../../.env.example', '../../../.env.example'])('kurulum şablonu olduğu gibi bırakılırsa başlamaz: %s', yol => {
        const { NODE_ENV: _, ...ortam } = sablon(yol);
        expect(anahtarHatalari(ortam)).toHaveLength(3);
        expect(anahtarHatalari({ ...ortam, JWT_SECRET: 'KURUMSAL_URETIM_ORTAMI_ICIN_GIZLI_JWT_ANAHTARI_DEGISTIRINIZ_2026' })).toHaveLength(3);
    });

    it('kısa, tekrarlı ya da ortak anahtar reddedilir', () => {
        expect(anahtarHatalari({ ...tam(), JWT_SECRET: rastgele().slice(0, 63) })[0]).toContain('64 karakterden kısa');
        expect(anahtarHatalari({ ...tam(), JWT_SECRET: 'a'.repeat(64) })[0]).toContain('tahmin edilebilir');
        const ayni = rastgele();
        expect(anahtarHatalari({ ...tam(), JWT_SECRET: ayni, ENCRYPTION_KEY: ayni })).toEqual(['Anahtarların her biri farklı olmalıdır.']);
    });

    it('deneme kurulumunda örnek şifreleme anahtarı olur, örnek oturum anahtarı olmaz', () => {
        const ornek = 'KURUMSAL_URETIM_ORTAMI_ICIN_AES256_SIFRELEME_ANAHTARI_DEGISTIRINIZ';
        expect(anahtarHatalari({ ...tam(), ENCRYPTION_KEY: ornek, NODE_ENV: 'development' })).toEqual([]);
        expect(anahtarHatalari({ ...tam(), JWT_SECRET: ornek, NODE_ENV: 'development' })).toHaveLength(1);
    });
});
