import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { ornekBelge } from './ornek-belge';
import { YAZI_TIPLERI, type YaziTipi } from './yazi-tipleri';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fontkit = require('fontkit');

const KOK = join(__dirname, '..', '..', '..');
const dosyalar = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? dosyalar(join(d, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [join(d, e.name)] : []));

describe('Belge motoru', () => {
    const adlar = Object.keys(YAZI_TIPLERI) as YaziTipi[];
    it.each(adlar)('%s bütün Türkçe harfleri içerir', ad => {
        const { N, O, Y, K, lira } = YAZI_TIPLERI[ad];
        for (const dosya of new Set([N, O, Y, K])) {
            const yazi = fontkit.openSync(join(KOK, 'assets', 'fonts', `${dosya}.ttf`));
            const eksik = [...`abcçdefgğhıijklmnoöprsştuüvyzABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZâîû0123456789%.,:;-()/•·${lira ? '₺' : ''}`].filter(h => !yazi.hasGlyphForCodePoint(h.codePointAt(0)));
            expect([dosya, eksik]).toEqual([dosya, []]);
        }
    });
    it.each(adlar)('%s ile örnek belge üretilir', async ad => {
        const pdf = await ornekBelge({ yazi: ad, punto: 10, ikiYana: true });
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        // Gömülü olmayan yazı tipi Türkçe harfleri bozar.
        expect(pdf.includes('Helvetica')).toBe(false);
    });
    it('ekrandaki yazı tipi listesi sunucudakiyle aynıdır', () => {
        const liste = readFileSync(join(KOK, '..', 'frontend', 'lib', 'belge-bicimi.ts'), 'utf8').match(/BELGE_YAZI_TIPLERI = \[([^\]]+)\]/)![1];
        expect([...liste.matchAll(/'([^']+)'/g)].map(m => m[1]).sort()).toEqual([...adlar].sort());
    });
    it('PDF ve Word yalnızca ortak motorla çizilir', () => {
        const izinli = [join('src', 'common', 'belge', 'belge.ts'), join('src', 'common', 'belge', 'word.ts')];
        expect(dosyalar(join(KOK, 'src')).filter(y => /(from |import\(|require\()['"](pdfkit|docx|docxtemplater|pizzip)['"]/.test(readFileSync(y, 'utf8'))).map(y => relative(KOK, y)).filter(y => !izinli.includes(y))).toEqual([]);
        expect(existsSync(join(KOK, 'assets', 'logo.png'))).toBe(true);
    });
});
