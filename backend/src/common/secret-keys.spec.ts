import { readFileSync } from 'fs';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { anahtarHatalari } from './secret-keys';

const rastgele = () => randomBytes(64).toString('hex');
const tam = () => ({ ENCRYPTION_KEY: rastgele(), LOG_SIGNING_KEY: rastgele() });
const sablon = (yol: string) => Object.fromEntries(readFileSync(join(__dirname, yol), 'utf8').split('\n')
    .map(s => /^(\w+)="?([^"]*)"?$/.exec(s.trim())).filter(Boolean).map(m => [m![1], m![2]]));

describe('gizli anahtarlar', () => {
    it('rastgele iki anahtarla uygulama başlar', () => expect(anahtarHatalari(tam())).toEqual([]));

    it('NODE_ENV ne olursa olsun eksik anahtar kabul edilmez', () => {
        for (const NODE_ENV of [undefined, 'development', 'production']) expect(anahtarHatalari({ NODE_ENV })).toHaveLength(2);
    });

    it.each(['../../.env.example', '../../../.env.example'])('kurulum şablonu olduğu gibi bırakılırsa başlamaz: %s', yol => {
        const { NODE_ENV: _, ...ortam } = sablon(yol);
        expect(anahtarHatalari(ortam)).toHaveLength(2);
        expect(anahtarHatalari({ ...ortam, ENCRYPTION_KEY: 'KURUMSAL_URETIM_ORTAMI_ICIN_AES256_SIFRELEME_ANAHTARI_DEGISTIRINIZ' })).toHaveLength(2);
    });

    it('kısa, tekrarlı ya da ortak anahtar reddedilir', () => {
        expect(anahtarHatalari({ ...tam(), ENCRYPTION_KEY: rastgele().slice(0, 31) })[0]).toContain('32 karakterden kısa');
        expect(anahtarHatalari({ ...tam(), LOG_SIGNING_KEY: 'a'.repeat(64) })[0]).toContain('tahmin edilebilir');
        const ayni = rastgele();
        expect(anahtarHatalari({ ...tam(), LOG_SIGNING_KEY: ayni, ENCRYPTION_KEY: ayni })).toEqual(['İki anahtar birbirinden farklı olmalıdır.']);
    });

    it('örnek anahtar yalnızca deneme kurulumunda kabul edilir', () => {
        const ortam = { ...tam(), ENCRYPTION_KEY: 'KURUMSAL_URETIM_ORTAMI_ICIN_AES256_SIFRELEME_ANAHTARI_DEGISTIRINIZ' };
        expect(anahtarHatalari({ ...ortam, NODE_ENV: 'development' })).toEqual([]);
        expect(anahtarHatalari({ ...ortam, NODE_ENV: 'production' })).toHaveLength(1);
    });
});
