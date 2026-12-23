/**
 * Açık ve koyu temanın renk tablosu. Tailwind sınıfları (bg-slate-50, hover:border-red-200/60 gibi) bu tablodaki
 * değişkenlere bağlanır; tema değişince sınıfın bütün saydamlık ve üzerine gelme biçimleri birlikte değişir.
 * Beyaz yazı (text-white) ve dolu renkler (400-900 arası zeminler) iki temada aynıdır.
 */
import colors from 'tailwindcss/colors';

type Uclu = [number, number, number];
type Tur = 'bg' | 'text' | 'border';

const NOTR = ['slate', 'gray'] as const;
const RENKLI = ['red', 'rose', 'orange', 'amber', 'yellow', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'pink'] as const;

const KOYU_YUZEY = '#111827';
const KOYU_NOTR: Record<Tur, Record<string, string>> = {
    bg: { 50: '#0f172a', 100: '#1e293b', 200: '#334155', 300: '#475569' },
    text: { 400: '#7d8da3', 500: '#94a3b8', 600: '#a3b1c4', 700: '#cbd5e1', 800: '#e2e8f0', 900: '#f1f5f9', 950: '#f8fafc' },
    border: { 50: '#1e293b', 100: '#1e293b', 200: '#1e293b', 300: '#334155' },
};
/** Açık tonların koyu karşılığı: rengin 500 tonu, yüzey rengiyle bu oranda karıştırılır. */
const KOYU_KARISIM: Record<'bg' | 'border', Record<string, number>> = {
    bg: { 50: 0.14, 100: 0.2, 200: 0.32 },
    border: { 50: 0.2, 100: 0.3, 200: 0.36, 300: 0.48 },
};
/** Koyu zeminde okunur yazı için kullanılan daha açık ton. */
const KOYU_YAZI_TONU: Record<string, string> = { 600: '400', 700: '300', 800: '300', 900: '300', 950: '200' };

const uclu = (hex: string): Uclu => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Uclu;
const karistir = (renk: string, oran: number) => {
    const [ust, alt] = [uclu(renk), uclu(KOYU_YUZEY)];
    return ust.map((d, i) => Math.round(d * oran + alt[i] * (1 - oran))).join(' ');
};

const acik: Record<string, string> = {};
const koyu: Record<string, string> = {};
const siniflar: Record<Tur, Record<string, any>> = { bg: {}, text: {}, border: {} };

function ekle(tur: Tur, aile: string, ton: string | null, acikRenk: string, koyuDeger: string) {
    const ad = `--${tur}-${aile}${ton ? `-${ton}` : ''}`;
    acik[ad] = uclu(acikRenk).join(' ');
    koyu[ad] = koyuDeger;
    const deger = `rgb(var(${ad}) / <alpha-value>)`;
    if (ton) (siniflar[tur][aile] ||= {})[ton] = deger;
    else siniflar[tur][aile] = deger;
}

for (const tur of ['bg', 'text', 'border'] as const) {
    for (const aile of NOTR) {
        for (const [ton, renk] of Object.entries(KOYU_NOTR[tur])) ekle(tur, aile, ton, (colors as any)[aile][ton], uclu(renk).join(' '));
    }
    for (const aile of RENKLI) {
        const tonlar = (colors as any)[aile];
        if (tur === 'text') {
            for (const [ton, koyuTon] of Object.entries(KOYU_YAZI_TONU)) ekle(tur, aile, ton, tonlar[ton], uclu(tonlar[koyuTon]).join(' '));
        } else {
            for (const [ton, oran] of Object.entries(KOYU_KARISIM[tur])) ekle(tur, aile, ton, tonlar[ton], karistir(tonlar[500], oran));
        }
    }
}
ekle('bg', 'white', null, '#ffffff', uclu(KOYU_YUZEY).join(' '));
ekle('text', 'black', null, '#000000', uclu('#f1f5f9').join(' '));
// Kritik risk (bordo) yazısı ve kenarlığı
ekle('text', 'kritik', null, '#7f1d1d', uclu('#fda4af').join(' '));
ekle('border', 'kritik', null, '#7f1d1d', uclu('#9f1239').join(' '));

export const TEMA_SINIFLARI = siniflar;
export const TEMA_DEGISKENLERI = { acik, koyu };
