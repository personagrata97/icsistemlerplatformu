import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { belgeKur } from './belge';
import { DURUMLAR } from './durumlar';
import { DURUMLAR as EKRANDAKI } from '../../../../frontend/lib/anlam';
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
    it('otuz bulguluk rapor yirmi sayfayı geçmez', async () => {
        const uzun = 'Döneminde kullandırılan işlemlerden örnekleme yoluyla seçilen dosyalar incelendi; belgelerin bir bölümü eksik bulundu ve sonradan tamamlandı. '.repeat(3);
        const b = belgeKur({ ad: 'Rapor' });
        for (let i = 0; i < 30; i++) b.bulgu({ baslik: `KAD-2026-${i} · Belge eksikliği`, etiketler: [['Yüksek', 'yuksek']], kunye: [['Termin', '31.03.2027']], alanlar: [['Tespit', uzun], ['Kriter', uzun], ['Kök Neden', 'Kısa metin'], ['Etki', 'Kısa metin'], ['Öneri', uzun], ['Birim Yanıtı', 'Kısa metin']] });
        expect((await b.bitir()).toString('latin1').match(/\/Type \/Page\b/g)!.length).toBeLessThanOrEqual(20);
    });
    it('içindekiler yalnızca uzun ve kapaklı raporda çıkar, kapağın arkasındadır', async () => {
        const sayfaSayisi = async (uzunluk: number) => {
            const b = belgeKur({ ad: 'Rapor', kapak: { baslik: 'Rapor' } });
            for (const s of ['Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı']) { b.baslik(s); b.paragraf('uzun metin '.repeat(uzunluk)); }
            const onceki = b.sayfaSayisi;
            return (await b.bitir()).toString('latin1').match(/\/Type \/Page\b/g)!.length - onceki;
        };
        expect(await sayfaSayisi(5)).toBe(0);
        expect(await sayfaSayisi(700)).toBe(1);
    });
    it('tablodaki bulgu ve içindekiler satırı tıklanınca ayrıntıya gider', async () => {
        const b = belgeKur({ ad: 'Rapor' });
        b.tablo({ kolonlar: ['Bulgu No'], satirlar: [['KAD-1'], ['KAD-2']], baglar: ['a', 'yok'] });
        b.bulgu({ anahtar: 'a', baslik: 'KAD-1', etiketler: [], kunye: [], alanlar: [['Tespit', 'Metin']] });
        const pdf = (await b.bitir()).toString('latin1');
        expect(pdf.match(/\/S \/GoTo/g)).toHaveLength(1);
        expect(pdf).toContain('(kayit-a)');
    });
    it('uzun metin sayfalara bölünür, kısa alan tek satır tutar', async () => {
        const b = belgeKur({ ad: 'Rapor' }), once = b.y;
        b.alanlar([['Tespit', 'Kısa']]);
        expect(b.y - once).toBeLessThan(30);
        b.alanlar([['Tespit', 'uzun metin '.repeat(1500)]]);
        expect((await b.bitir()).toString('latin1').match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(3);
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
    it('durum renkleri ekrandakiyle aynıdır', () => {
        expect(DURUMLAR).toEqual(EKRANDAKI);
    });
});
