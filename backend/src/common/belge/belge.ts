import * as fs from 'fs';
import * as path from 'path';
import { BRAND_COLORS } from '../brand-colors';
import { logoYolu } from '../kurum/kurum-kimligi';
import { ORG } from '../org-config';
import { getActiveGovernanceConfig } from '../governance-config.types';
import { YAZI_TIPLERI, yaziTipi, type Kalinlik, type YaziTipi } from './yazi-tipleri';
import { tarihSaatYaz } from '../tarih';
import { DURUMLAR } from './durumlar';

const PDFDocument = require('pdfkit');

/**
 * Platformun bütün PDF belgelerinin tek motoru. Yazı tipi, renk, hiza, sütun genişliği, sayfa geçişi, kapak, üst ve alt
 * bilgi burada belirlenir; belgeyi hazırlayan servis yalnızca içeriği verir.
 *
 * Hiza: tutar sağa, uzun metin sola, kalan her şey (kod, tarih, durum, sayı) ortaya yaslanır; başlık sütununa uyar.
 * Sayfaya sığmayan geniş tablo kesilmez, baştaki sabit sütunları yineleyerek ikinci tabloda sürer.
 */
/** İki elemanlı hücrede ikinci metin, ekrandaki listelerde olduğu gibi altta küçük ve soluk yazılır. */
export type Hucre = string | number | null | undefined;
export type TabloHucresi = Hucre | [ana: Hucre, alt: Hucre];
type Hiza = 'left' | 'center' | 'right';
export type Renk = 'mavi' | 'yesil' | 'turuncu' | 'kirmizi' | 'gri' | 'kritik' | 'yuksek' | 'orta' | 'dusuk';
export interface Kolon {
    ad: string;
    hiza?: Hiza;
    /** Durum ve risk gibi alanlar ekrandaki gibi renkli etiketle yazılır */
    etiket?: (deger: string) => Renk;
}
export interface Tablo {
    kolonlar: (string | Kolon)[];
    satirlar: TabloHucresi[][];
    /** Satıra tıklanınca gidilecek kaydın anahtarı; kayıt aynı belgede bulgu() ile yazılır */
    baglar?: (string | null | undefined)[];
    /** Tablo bölünürse her parçada yinelenen baştaki sütun sayısı */
    sabit?: number;
    /** İmza alanı gibi elle doldurulacak satırların yüksekliği */
    satirYuksekligi?: number;
    bos?: string;
}
export interface Kapak {
    /** Belgenin konusu: denetlenen birim, şube ya da dönem. Belge adının üstünde kendi satırında durur. */
    konu?: string | null;
    baslik: string;
    altBaslik?: string | null;
    no?: string | null;
    /** Rapor olmayan belgede numaranın adı; raporda "Rapor No" yazar */
    noAdi?: string;
    bilgiler?: [string, Hucre][];
}
export interface BelgeAyari {
    ad: string;
    /** Üst bilgide belge adının altında yazan kayıt: "ŞUB-2026-03 · Kadıköy Şubesi" */
    kayit?: string;
    birim?: string;
    yatay?: boolean;
    kapak?: Kapak;
    /** Sayfa ortasında soluk yazı: gizlilik ibaresi ya da "Taslak" */
    filigran?: string | false;
    hazirlayan?: string;
    /** Kurumun seçtiği biçim yerine geçer; yalnızca örnek belgede */
    bicim?: Bicim;
}

const VARLIKLAR = path.join(process.cwd(), 'assets');
type Yazi = Kalinlik;
/** Kurum bilgileri ekranında seçilen yazı tipi, metin boyutu ve paragraf hizası */
/** İki yana yaslamada sözcük arasına eklenen en büyük boşluğun yazı boyuna oranı */
const EN_COK_ACILMA = 0.4;

export interface Bicim { yazi: YaziTipi; punto: number; ikiYana: boolean }
export function kurumBicimi(): Bicim {
    const k = getActiveGovernanceConfig().identity;
    return { yazi: yaziTipi(k?.fontFamily), punto: Math.min(14, Math.max(8, Number(k?.bodyFontSizePt) || 10)), ikiYana: k?.textAlign !== 'left' };
}

const R = {
    metin: '#1e293b', ikincil: '#475569', soluk: '#64748b', cizgi: '#e2e8f0', zemin: '#f8fafc', beyaz: '#ffffff',
    get marka() { return BRAND_COLORS.primary; },
};
/** Ekrandaki etiketlerle aynı renkler (frontend lib/anlam.ts, lib/risk-colors.ts) */
export const ETIKET: Record<Renk, { zemin: string; yazi: string; dolu: string }> = {
    mavi: { zemin: '#eff6ff', yazi: '#1d4ed8', dolu: '#3b82f6' }, yesil: { zemin: '#ecfdf5', yazi: '#047857', dolu: '#10b981' },
    turuncu: { zemin: '#fffbeb', yazi: '#b45309', dolu: '#f59e0b' }, kirmizi: { zemin: '#fef2f2', yazi: '#b91c1c', dolu: '#ef4444' },
    gri: { zemin: '#f1f5f9', yazi: '#475569', dolu: '#94a3b8' },
    kritik: { zemin: '#7f1d1d', yazi: '#ffffff', dolu: '#7f1d1d' }, yuksek: { zemin: '#fee2e2', yazi: '#b91c1c', dolu: '#dc2626' },
    orta: { zemin: '#ffedd5', yazi: '#c2410c', dolu: '#f97316' }, dusuk: { zemin: '#fef9c3', yazi: '#854d0e', dolu: '#facc15' },
};
const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr-TR');
export const riskRengi = (d: string): Renk => ({ kritik: 'kritik', 'yüksek': 'yuksek', orta: 'orta', 'düşük': 'dusuk' } as Record<string, Renk>)[kucuk(d)] ?? 'gri';
const DURUM_RENGI = { success: 'yesil', warning: 'turuncu', danger: 'kirmizi', info: 'mavi' } as const;
const DURUM = new Map(Object.entries(DURUMLAR).flatMap(([anlam, adlar]) => adlar.map(d => [kucuk(d), DURUM_RENGI[anlam as keyof typeof DURUM_RENGI]] as const)));
export const durumRengi = (d: string): Renk => DURUM.get(kucuk(d)) ?? 'gri';

const KENAR = 48;
const [UST, ALT] = [92, 58];
const UZUN_METIN = 24;
const [EN_DAR, EN_GENIS] = [34, 200];
const PAY = 6;

const punto0 = (sutun: number) => (sutun > 10 ? 7 : sutun > 7 ? 7.8 : 8.6);

/** Yazı tipinde karşılığı olmayan simge kutu olarak basılmasın diye temizlenir; Türkçe harfler olduğu gibi kalır. */
const simgesiz = (s: string) => s.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200f\ufeff\u202a-\u202e]/g, '').replace(/[☑✓✔]/g, '•').replace(/→/g, '-').replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F]/gu, '');
const bosMu = (s: string) => s === '-' || s.trim() === '';

/** Sütunun hizası içeriğinden bulunur. */
export function sutunHizasi(degerler: string[]): Hiza {
    const dolu = degerler.filter(d => !bosMu(d));
    if (!dolu.length) return 'center';
    if (dolu.every(d => /^-?₺?\s?-?[\d.]+,\d{2}(\s?(₺|TL|USD|EUR|\$|€))?$/.test(d))) return 'right';
    return dolu.some(d => d.length > UZUN_METIN) ? 'left' : 'center';
}

/**
 * Belgenin altındaki imza. `imza` boş bırakılırsa belge sistem dışında imzalanır ve yer ayrılır;
 * tarih verilirse elektronik ortamda imzalanmıştır, null ise imzası bekleniyordur.
 */
export interface Imzaci { ad?: string | null; unvan: string; /** İmzanın adına atıldığı birim */ makam?: string | null; aciklama?: string | null; imza?: Date | null }
export const imzaMetni = (i: Date | null) => (i ? `Elektronik ortamda imzalandı\n${tarihSaatYaz(i)}` : 'İmza bekleniyor');

export interface BulguYazimi { anahtar?: string; baslik: string; etiketler: [string, Renk][]; kunye: [string, string | null | undefined][]; alanlar: [string, Hucre][] }

export type Belge = ReturnType<typeof belgeKur>;

export function belgeKur({ ad, kayit, birim = ORG.departmentName, yatay, kapak, filigran, hazirlayan, bicim = kurumBicimi() }: BelgeAyari) {
    const tip = YAZI_TIPLERI[bicim.yazi];
    /** Yazı boyları 10 punto metne göre tanımlıdır; seçilen boyla birlikte büyür. Geniş ve dar yazı tipleri dengelenir. */
    const olcek = (bicim.punto / 10) * tip.en;
    const P = (n: number) => n * (1 + (olcek - 1) * (n > 12 ? 0.4 : 1));
    // ₺ simgesi olmayan yazı tipinde tutar "TL" ile yazılır.
    const temizle = (s: string) => (tip.lira ? simgesiz(s) : simgesiz(s).replace(/₺\s?(-?[\d.,]+)/g, '$1 TL').replace(/₺/g, 'TL'));
    const metin = (h: Hucre) => (h === null || h === undefined || h === '' ? '-' : temizle(String(h)));
    const doc = new PDFDocument({
        size: 'A4', layout: yatay ? 'landscape' : 'portrait', bufferPages: true, autoFirstPage: false, font: path.join(VARLIKLAR, 'fonts', `${tip.N}.ttf`),
        margins: { top: UST, bottom: ALT, left: KENAR, right: KENAR },
        info: { Title: ad, Author: hazirlayan || birim, Creator: 'Pharos', Producer: 'Pharos' },
    });
    const parcalar: Buffer[] = [];
    doc.on('data', (p: Buffer) => parcalar.push(p));
    // Dosya eksikse belge üretilmez; yerine geçen yazı tipi Türkçe harfleri bozar.
    for (const k of ['N', 'O', 'Y', 'K'] as const) doc.registerFont(k, path.join(VARLIKLAR, 'fonts', `${tip[k]}.ttf`));
    doc.addPage();

    const [G, Y] = [doc.page.width, doc.page.height];
    const alan = G - 2 * KENAR, dip = Y - ALT;
    const logo = logoYolu();
    let y = UST;
    let bolum = 0;
    const icindekiler: { baslik: string; sayfa: number; hedef: string; alt?: boolean }[] = [];
    /** Tıklanınca belge içinde bir kayda götüren alanlar; hedefi belgede olmayan bağlantı yazılmaz. */
    const baglantilar: { sayfa: number; x: number; y: number; g: number; h: number; hedef: string }[] = [];
    const hedefler = new Set<string>();
    const hedefKoy = (baslik: string, hedef: string, alt = false) => {
        doc.addNamedDestination(hedef, 'XYZ', 0, y - 14, null);
        hedefler.add(hedef);
        icindekiler.push({ baslik, sayfa: doc.bufferedPageRange().count, hedef, alt });
        if (alt && sonBolum) sonBolum.addItem(baslik); else sonBolum = doc.outline.addItem(baslik);
    };
    let sonBolum: PDFKit.PDFOutline | null = null;

    const yaz = (s: string, x: number, yy: number, g: number, { yazi = 'N' as Yazi, punto = 9.5, renk = R.metin, hiza = 'left' as Hiza, tek = false, aralik = 2.5 } = {}) => {
        doc.font(yazi).fontSize(P(punto)).fillColor(renk);
        // pdfkit sayfa dibine yakın yazıda kendiliğinden sayfa açmasın diye alt boşluk geçici olarak kaldırılır.
        const alt = doc.page.margins.bottom; doc.page.margins.bottom = 0;
        doc.text(s, x, yy, { width: g, align: hiza, lineGap: aralik, ...(tek && { height: P(punto) * 1.5, ellipsis: true, lineBreak: true }) });
        doc.page.margins.bottom = alt;
    };
    const boy = (s: string, g: number, yazi: Yazi, punto: number, aralik = 2.5): number => doc.font(yazi).fontSize(P(punto)).heightOfString(s, { width: g, lineGap: aralik });
    const en = (s: string, yazi: Yazi, punto: number): number => Math.max(0, ...s.split('\n').map(p => doc.font(yazi).fontSize(P(punto)).widthOfString(p)));
    /** Yazı tipinin satır yüksekliği oranı; tek satırlık yazıyı dikeyde ortalamak için */
    const dikeyOran = doc.font('O').fontSize(100).currentLineHeight(true) / 100;
    const cizgi = (x1: number, yy: number, x2: number, renk = R.cizgi, kalin = 0.7) => doc.moveTo(x1, yy).lineTo(x2, yy).lineWidth(kalin).strokeColor(renk).stroke();
    /** Sayfa ortasında bölünen kaydın adı; yeni sayfanın başına yazılır. */
    let devam = '';
    const sayfa = () => {
        doc.addPage(); y = UST;
        if (devam) { yaz(`${devam} (devam)`, KENAR + 10, y, alan - 20, { punto: 8.5, renk: R.soluk, tek: true, aralik: 0 }); y += 20; }
    };
    const yer = (gerekli: number) => { if (y + gerekli > dip) sayfa(); };
    const etiketCiz = (s: string, x: number, yy: number, g: number, renk: Renk, punto: number, hiza: Hiza = 'center') => {
        const eg = Math.min(g, en(s, 'O', punto) + 12), eh = P(punto) + 6;
        const ex = hiza === 'center' ? x + (g - eg) / 2 : hiza === 'right' ? x + g - eg : x;
        doc.roundedRect(ex, yy, eg, eh, eh / 2).fill(ETIKET[renk].zemin);
        yaz(s, ex + 3, yy + (eh - P(punto) * dikeyOran) / 2, eg - 6, { yazi: 'O', punto, renk: ETIKET[renk].yazi, hiza: 'center', tek: true, aralik: 0 });
        return eh;
    };

    const satirBoyu = (punto: number) => P(punto) * (punto < 10 ? 1.45 : 1.62);
    /** Ölçü pahalı olduğundan her kelime bir kez ölçülür. */
    const kelimeler = new Map<string, number>();
    const kelimeEni = (k: string, yazi: Yazi, punto: number) => {
        const anahtar = `${yazi}${punto}${k}`;
        let e = kelimeler.get(anahtar);
        if (e === undefined) kelimeler.set(anahtar, e = en(k, yazi, punto));
        return e;
    };
    /** Metni verilen genişlikte satırlara böler ve sayfa bitince sonrakinden sürdürür. */
    const akit = (s: string, x: number, g: number, { punto = 10, renk = R.metin, yazi = 'N' as Yazi, hiza = 'left' as Hiza } = {}) => {
        const satirlar: { s: string; son: boolean }[] = [], bosluk = kelimeEni(' ', yazi, punto);
        for (const ham of s.split('\n')) {
            let satir = '', dolu = 0;
            for (const k of ham.split(' ')) {
                const ke = kelimeEni(k, yazi, punto);
                if (satir && dolu + bosluk + ke > g) { satirlar.push({ s: satir, son: false }); satir = k; dolu = ke; } else { dolu += satir ? bosluk + ke : ke; satir = satir ? `${satir} ${k}` : k; }
            }
            satirlar.push({ s: satir, son: true });
        }
        const h = satirBoyu(punto);
        if (satirlar.length > 1) yer(h * 2);
        for (const { s, son } of satirlar) {
            yer(h);
            // İki yana yaslı metinde satırdaki boşluk kelime aralarına dağıtılır; paragrafın son satırı olduğu gibi kalır.
            const aralik = s.split(' ').length - 1;
            const acilma = bicim.ikiYana && hiza === 'left' && !son && aralik > 0 ? (g - en(s, yazi, punto)) / aralik : 0;
            // Uzun bir sözcük alt satıra geçince boşluklar fazla açılıyorsa satır sola yaslı kalır.
            const pay = acilma > P(punto) * EN_COK_ACILMA ? 0 : acilma;
            if (s) { doc.font(yazi).fontSize(P(punto)).fillColor(renk); if (pay > 0) doc.text(s, x, y, { lineBreak: false, wordSpacing: pay }); else yaz(s, x, y, g + 2, { punto, renk, yazi, hiza }); }
            y += h;
        }
    };

    if (kapak) {
        doc.rect(0, 0, 10, Y).fill(R.marka);
        doc.image(logo, KENAR + 12, 58, { fit: [170, 44] });
        const g = alan - 24, x = KENAR + 12;
        let ky = Y * 0.33;
        yaz(temizle(birim), x, ky, g, { yazi: 'O', punto: 12, renk: R.marka });
        ky += 26;
        // Konu ve belge adı ayrı satırlarda; yazı boyu sayfaya göre, en çok iki satıra sığacak kadar küçülür.
        const buyuk = (s: string, enBuyuk: number, yazi: Yazi, renk: string) => {
            let punto = enBuyuk;
            while (punto > 16 && boy(s, g, yazi, punto, 0) > P(punto) * 1.6 * 2) punto -= 1;
            yaz(s, x, ky, g, { yazi, punto, renk, aralik: 0 });
            ky += boy(s, g, yazi, punto, 0);
        };
        if (kapak.konu) { buyuk(temizle(kapak.konu), 30, 'K', R.metin); ky += 2; }
        buyuk(temizle(kapak.baslik), kapak.konu ? 21 : 30, kapak.konu ? 'O' : 'K', kapak.konu ? R.ikincil : R.metin);
        if (kapak.altBaslik) { ky += 6; yaz(temizle(kapak.altBaslik), x, ky, g, { punto: 12, renk: R.soluk }); ky += boy(temizle(kapak.altBaslik), g, 'N', 12); }
        ky += 22;
        doc.rect(x, ky, 54, 3).fill(R.marka);
        const bilgiler: [string, Hucre][] = [...(kapak.no ? [[kapak.noAdi ?? 'Rapor No', kapak.no] as [string, Hucre]] : []), ...(kapak.bilgiler ?? [])].filter(([, d]) => d !== null && d !== undefined && d !== '');
        const sutun = (g - 24) / 2;
        const satirlar: [string, Hucre][][] = [];
        for (let i = 0; i < bilgiler.length; i += 2) satirlar.push(bilgiler.slice(i, i + 2));
        const boylar = satirlar.map(s => 24 + Math.max(...s.map(([, d]) => boy(metin(d), sutun, 'O', 10.5))) + 12);
        let by = Y - 92 - boylar.reduce((t, b) => t + b, 0);
        satirlar.forEach((s, i) => {
            cizgi(x, by, x + g);
            s.forEach(([a, d], j) => {
                const bx = x + j * (sutun + 24);
                yaz(temizle(a), bx, by + 9, sutun, { punto: 8.5, renk: R.soluk });
                yaz(metin(d), bx, by + 23, sutun, { yazi: 'O', punto: 10.5 });
            });
            by += boylar[i];
        });
        cizgi(x, by, x + g);
        yaz(ORG.companyFullName, x, Y - 62, g * 0.7, { punto: 8.5, renk: R.soluk });
        yaz(ORG.confidentiality, x + g * 0.7, Y - 62, g * 0.3, { yazi: 'O', punto: 8.5, renk: R.soluk, hiza: 'right' });
        sayfa();
    }

    const belge = {
        doc,
        /** Uzun raporlarda kapaktan sonra; içeriği belge bitince yazılır. */
        /** Belge başlığı; kapağı olmayan tek sayfalık belgelerde */
        belgeBasligi(baslik: string, alt?: string, foto?: Buffer) {
            const ust = y, capi = 64;
            if (foto) {
                doc.save().circle(KENAR + alan - capi / 2, y + capi / 2, capi / 2).clip();
                doc.image(foto, KENAR + alan - capi, y, { cover: [capi, capi], align: 'center', valign: 'center' }).restore();
                y += 12;
            }
            const h = boy(temizle(baslik), alan, 'K', 17, 0);
            yaz(temizle(baslik), KENAR, y, alan, { yazi: 'K', punto: 17, aralik: 0 });
            y += h + 2;
            if (alt) { yaz(temizle(alt), KENAR, y, alan, { punto: 10, renk: R.soluk }); y += boy(temizle(alt), alan, 'N', 10); }
            y = Math.max(y, foto ? ust + capi : 0) + 16;
        },
        baslik(ham: string, { numara = true, pay = 110 } = {}) {
            const s = `${numara ? `${++bolum}. ` : ''}${temizle(ham)}`;
            if (y > UST) y += 10;
            yer(pay);
            const h = boy(s, alan - 14, 'Y', 13, 0);
            hedefKoy(s, `bolum-${icindekiler.length + 1}`);
            doc.roundedRect(KENAR, y + 1, 4, h - 2, 2).fill(R.marka);
            yaz(s, KENAR + 14, y, alan - 14, { yazi: 'Y', punto: 13, aralik: 0 });
            y += h + 12;
        },
        altBaslik(ham: string, pay = 60) {
            // Önceki bölümden ayrılsın; sayfa başında boşluk bırakılmaz.
            if (y > UST) y += 6;
            yer(pay);
            const h = boy(temizle(ham), alan, 'Y', 10.5, 0);
            yaz(temizle(ham), KENAR, y, alan, { yazi: 'Y', punto: 10.5, aralik: 0 });
            y += h + 6;
        },
        paragraf(ham: Hucre, { punto = 10, renk = R.metin, yazi = 'N' as Yazi, hiza = 'left' as Hiza } = {}) {
            for (const parca of metin(ham).split(/\n{2,}/)) { akit(parca, KENAR, alan, { punto, renk, yazi, hiza }); y += 5; }
            y += 5;
        },
        /** Alan adı solda, metni aynı satırda sağında; kısa metin tek satır tutar, uzun metin sayfa sonunda satır satır bölünür. */
        alanlar(ham: [string, Hucre, Renk?][]) {
            const dolu = ham.filter(([, d]) => d !== null && d !== undefined && d !== '');
            if (!dolu.length) return;
            const adEni = Math.min(140, Math.max(66, ...dolu.map(([a]) => en(temizle(a), 'Y', 9))) + 28);
            for (const [i, [a, d, renk]] of dolu.entries()) {
                yer(satirBoyu(9.5) * Math.min(2, boy(metin(d), alan - adEni, 'N', 9.5) > satirBoyu(9.5) * 1.5 ? 2 : 1) + 14);
                if (i && y > UST) { cizgi(KENAR + 10, y, KENAR + alan - 10); y += 7; }
                yaz(temizle(a), KENAR + 10, y + (P(9.5) - P(9)) * 0.9, adEni - 18, { yazi: 'Y', punto: 9, renk: R.soluk, tek: true, aralik: 0 });
                if (renk) { etiketCiz(metin(d), KENAR + adEni, y - 2, alan - adEni, renk, 8, 'left'); y += satirBoyu(9.5); }
                else akit(metin(d).replace(/\n{2,}/g, '\n'), KENAR + adEni, alan - adEni - 10, { punto: 9.5 });
                y += 6;
            }
            y += 8;
        },
        /** Raporda tek bulgu: başlığın yanında riski ve durumu, altında künyesi ve metinleri. Kısa bulgu sayfanın dörtte birini geçmez. */
        bulgu({ anahtar, baslik, etiketler, kunye, alanlar }: BulguYazimi) {
            const pay = etiketler.reduce((t, [s]) => t + en(s, 'O', 8) + 18, 0), g = alan - pay - 24;
            const h = boy(temizle(baslik), g, 'Y', 10.5, 0);
            const k = kunye.filter(([, d]) => d).map(([a, d]) => `${a}: ${d}`).join('   ·   ');
            const kh = k ? boy(temizle(k), alan - 20, 'N', 8.5, 0) + 4 : 0, serit = h + kh + 18;
            if (y > UST) y += 8;
            yer(serit + 60);
            hedefKoy(temizle(baslik), anahtar ? `kayit-${anahtar}` : `bolum-${icindekiler.length + 1}`, true);
            doc.roundedRect(KENAR, y, alan, serit, 6).fillAndStroke(R.zemin, R.cizgi);
            const alt = y + serit + 9;
            y += 9;
            yaz(temizle(baslik), KENAR + 10, y, g, { yazi: 'Y', punto: 10.5, aralik: 0 });
            let x = KENAR + alan - pay - 4;
            for (const [s, renk] of etiketler) { etiketCiz(s, x, y - 1, 400, renk, 8, 'left'); x += en(s, 'O', 8) + 18; }
            if (k) yaz(temizle(k), KENAR + 10, y + h + 4, alan - 20, { punto: 8.5, renk: R.soluk, aralik: 0 });
            y = alt; devam = temizle(baslik);
            belge.alanlar(alanlar);
            devam = '';
        },
        maddeler(liste: Hucre[]) {
            for (const m of liste) {
                const s = metin(m), h = boy(s, alan - 18, 'N', 10);
                yer(Math.min(h, dip - UST));
                doc.circle(KENAR + 6, y + P(10) * 0.56, 1.8).fill(R.marka);
                yaz(s, KENAR + 18, y, alan - 18, { punto: 10 });
                y += h + 5;
            }
            y += 6;
        },
        /** Alan adı ve değeri; ekrandaki bilgi kutusu gibi iki sütunlu. Boş alan yazılmaz, uzun değer satırı kaplar. */
        bilgi(ham: [string, Hucre, Renk?][], { sutun: oran = 2 as number | number[], bosYaz = false } = {}) {
            const alanlar = ham.filter(([, d]) => bosYaz || (d !== null && d !== undefined && d !== ''));
            if (!alanlar.length) return;
            // Sütunlar eşit ya da verilen oranlarda genişliktedir; oran, alt alta gelen kutularda hizayı korur.
            const oranlar = typeof oran === 'number' ? Array<number>(oran).fill(1) : oran, sutun = oranlar.length;
            const ic = alan - 28, birim = (ic - 16 * (sutun - 1)) / oranlar.reduce((t, n) => t + n, 0);
            const g = (j: number) => oranlar[j] * birim, sol = (j: number) => oranlar.slice(0, j).reduce((t, n) => t + n * birim + 16, 0);
            const satirlar: [string, Hucre, Renk?][][] = [];
            let satir: [string, Hucre, Renk?][] = [];
            const uzunMu = (d: Hucre, j: number) => sutun > 1 && boy(metin(d), g(j), 'O', 9.5) > 34;
            for (const a of alanlar) {
                if (!a[2] && uzunMu(a[1], satir.length)) { if (satir.length) satirlar.push(satir); satirlar.push([a]); satir = []; continue; }
                satir.push(a);
                if (satir.length === sutun) { satirlar.push(satir); satir = []; }
            }
            if (satir.length) satirlar.push(satir);
            const olc = (s: [string, Hucre, Renk?][]) => 13 + Math.max(...s.map(([, d, renk], j) => (renk ? 14 : boy(metin(d), s.length === 1 && uzunMu(d, j) ? ic : g(j), 'O', 9.5)))) + 10;
            let i = 0;
            while (i < satirlar.length) {
                yer(olc(satirlar[i]) + 22);
                let h = 12, son = i;
                while (son < satirlar.length && (son === i || y + h + olc(satirlar[son]) + 2 <= dip)) h += olc(satirlar[son++]);
                doc.roundedRect(KENAR, y, alan, h + 2, 6).fillAndStroke(R.zemin, R.cizgi);
                let sy = y + 12;
                for (; i < son; i++) {
                    satirlar[i].forEach(([a, d, renk], j) => {
                        const x = KENAR + 14 + sol(j), sg = satirlar[i].length === 1 && !renk && uzunMu(d, j) ? ic : g(j);
                        yaz(temizle(a), x, sy, sg, { punto: 8, renk: R.soluk });
                        if (renk && !bosMu(metin(d))) etiketCiz(metin(d), x, sy + 13, sg, renk, 8, 'left');
                        else yaz(metin(d), x, sy + 12.5, sg, { yazi: 'O', punto: 9.5 });
                    });
                    sy += olc(satirlar[i]);
                }
                y += h + 14;
            }
        },
        /** Sayı kartları; ekrandaki gibi yan yana */
        sayilar(kartlar: { ad: string; deger: Hucre; renk?: Renk }[]) {
            const enCok = yatay ? 6 : 4, ara = 10;
            for (let i = 0; i < kartlar.length; i += enCok) {
                const dilim = kartlar.slice(i, i + enCok);
                const n = kartlar.length > enCok ? enCok : dilim.length, g = (alan - ara * (n - 1)) / n;
                const adBoyu = Math.max(...dilim.map(k => boy(temizle(k.ad), g - 24, 'N', 8.5, 0)));
                const h = 42 + adBoyu;
                yer(h + 10);
                dilim.forEach((k, j) => {
                    const x = KENAR + j * (g + ara);
                    doc.roundedRect(x, y, g, h, 6).fillAndStroke(R.beyaz, R.cizgi);
                    if (k.renk) doc.roundedRect(x + 10, y + 12, 3, h - 24, 1.5).fill(ETIKET[k.renk].dolu);
                    yaz(metin(k.deger), x + 20, y + 9, g - 28, { yazi: 'K', punto: 17, tek: true, aralik: 0 });
                    yaz(temizle(k.ad), x + 20, y + 34, g - 26, { punto: 8.5, renk: R.ikincil, aralik: 0 });
                });
                y += h + ara;
            }
            y += 6;
        },
        /** Yatay çubuklarla dağılım: ad, çubuk, sayı ve pay */
        /** Sayılacak kayıt yoksa başlığıyla birlikte hiç yazılmaz. */
        dagilim(satirlar: { ad: string; sayi: number; renk?: Renk }[], baslik?: string) {
            const toplam = satirlar.reduce((t, s) => t + s.sayi, 0);
            if (!toplam) return;
            if (baslik) belge.altBaslik(baslik, 44);
            const enBuyuk = Math.max(1, ...satirlar.map(s => s.sayi));
            const adG = Math.min(170, Math.max(...satirlar.map(s => en(temizle(s.ad), 'O', 9))) + 12), sagG = 78, cx = KENAR + adG, cg = alan - adG - sagG;
            for (const s of satirlar) {
                yer(22);
                yaz(temizle(s.ad), KENAR, y, adG - 8, { yazi: 'O', punto: 9, renk: R.ikincil, tek: true, aralik: 0 });
                doc.roundedRect(cx, y + 3, cg, 8, 4).fill('#f1f5f9');
                if (s.sayi) doc.roundedRect(cx, y + 3, Math.max(8, cg * (s.sayi / enBuyuk)), 8, 4).fill(ETIKET[s.renk ?? 'mavi'].dolu);
                yaz(`${s.sayi.toLocaleString('tr-TR')}  (%${((s.sayi / toplam) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })})`, cx + cg, y, sagG, { yazi: 'O', punto: 9, hiza: 'right', tek: true, aralik: 0 });
                y += 21;
            }
            y += 8;
        },
        /** Kenarı renkli açıklama kutusu */
        kutu(baslik: string | null, ham: Hucre, renk: Renk = 'mavi') {
            const s = metin(ham), g = alan - 32;
            const hb = baslik ? boy(temizle(baslik), g, 'Y', 9.5, 0) + 3 : 0, h = hb + boy(s, g, 'N', 9.5) + 22;
            if (h > dip - UST) { if (baslik) belge.altBaslik(baslik); return belge.paragraf(s); }
            yer(h);
            doc.roundedRect(KENAR, y, alan, h, 6).fillAndStroke(ETIKET[renk].zemin, R.cizgi);
            doc.roundedRect(KENAR, y, 4, h, 2).fill(ETIKET[renk].dolu);
            if (baslik) yaz(temizle(baslik), KENAR + 18, y + 11, g, { yazi: 'Y', punto: 9.5, aralik: 0 });
            yaz(s, KENAR + 18, y + 11 + hb, g);
            y += h + 12;
        },
        tablo({ kolonlar, satirlar, baglar, sabit = 1, satirYuksekligi, bos }: Tablo) {
            if (!satirlar.length) return belge.paragraf(bos ?? 'Kayıt yok.', { renk: R.soluk });
            const tanim = kolonlar.map(k => (typeof k === 'string' ? { ad: k } as Kolon : k));
            const basliklar = tanim.map(k => metin(k.ad));
            const ana = (h: TabloHucresi) => (Array.isArray(h) ? h[0] : h);
            const altYazi = (st: string[], i: number) => altlar.get(st)?.[i] ?? '';
            const altlar = new Map<string[], string[]>();
            const govde = satirlar.map(s => {
                const st = basliklar.map((_, i) => (satirYuksekligi && s[i] === '' ? '' : metin(ana(s[i]))));
                altlar.set(st, basliklar.map((_, i) => { const h = s[i]; return Array.isArray(h) && !bosMu(metin(h[1])) ? metin(h[1]) : ''; }));
                return st;
            });
            const altPunto = punto0(basliklar.length) - 0.8;
            const hizalar = tanim.map((k, i) => k.hiza ?? (k.etiket ? 'center' : sutunHizasi(govde.map(s => s[i]))));
            const punto = punto0(basliklar.length);
            const enUzunKelime = (s: string, yazi: Yazi) => Math.max(0, ...s.split(/\s+/).map(k => en(k, yazi, punto)));
            const etiketEni = (s: string) => en(s, 'O', punto - 0.4) + 13;
            const hucreEni = (i: number, s: string) => (tanim[i].etiket ? etiketEni(s) : en(s, i === 0 ? 'O' : 'N', punto));
            // Sütun, en uzun kelimesi bölünmeyecek kadar geniş olur; tek satıra sığan içerik için genişler.
            const enAz = basliklar.map((b, i) => Math.min(EN_GENIS, Math.max(EN_DAR, enUzunKelime(b, 'Y'), ...govde.map(s => (hizalar[i] === 'left' && !tanim[i].etiket ? enUzunKelime(s[i], i === 0 ? 'O' : 'N') : hucreEni(i, s[i])))) + 2 * PAY + 1));
            const istenen = basliklar.map((b, i) => Math.max(enAz[i], Math.min(EN_GENIS, Math.max(en(b, 'Y', punto), ...govde.map(s => hucreEni(i, s[i]))) + 2 * PAY + 1)));
            const topla = (l: number[], g: number[]) => l.reduce((t, i) => t + g[i], 0);
            const bolumler: number[][] = [];
            const sabitler = basliklar.map((_, i) => i).slice(0, sabit);
            let parca = [...sabitler];
            for (let i = sabit; i < basliklar.length; i++) {
                if (parca.length > sabit && topla([...parca, i], enAz) > alan) { bolumler.push(parca); parca = [...sabitler]; }
                parca.push(i);
            }
            bolumler.push(parca);

            for (const sutunlar of bolumler) {
                // Boş kalan ya da eksik gelen genişlik, daralabilen sütunlara payı oranında dağıtılır.
                const [dar, genis] = [topla(sutunlar, enAz), topla(sutunlar, istenen)];
                const oran = genis > dar ? Math.max(0, Math.min(1, (alan - dar) / (genis - dar))) : 0;
                let g = sutunlar.map(i => enAz[i] + (istenen[i] - enAz[i]) * oran);
                const kalan = alan - g.reduce((t, x) => t + x, 0);
                const esnek = sutunlar.filter(i => hizalar[i] === 'left');
                const alici = esnek.length ? esnek : sutunlar;
                const pay = sutunlar.reduce((t, i, s) => t + (alici.includes(i) ? g[s] : 0), 0);
                g = g.map((x, s) => (alici.includes(sutunlar[s]) ? x + kalan * (x / pay) : x));
                const xler = g.map((_, s) => KENAR + g.slice(0, s).reduce((t, x) => t + x, 0));

                const basBoyu = Math.max(...sutunlar.map((i, s) => boy(basliklar[i], g[s] - 2 * PAY, 'Y', punto, 0))) + 14;
                const dikey = punto < 8 ? 4 : 5.5;
                const kalin = (st: string[], i: number): Yazi => (i === 0 || altYazi(st, i) ? 'O' : 'N');
                const hucreBoyu = (st: string[], i: number, gg: number) => boy(st[i], gg, kalin(st, i), punto, 1.5) + (altYazi(st, i) ? boy(altYazi(st, i), gg, 'N', altPunto, 1) : 0);
                const satirBoyu = (st: string[]) => Math.max(satirYuksekligi ?? 0, ...sutunlar.map((i, s) => (tanim[i].etiket ? P(punto) + 6 : hucreBoyu(st, i, g[s] - 2 * PAY))).map(h => h + 2 * dikey));
                const basCiz = () => {
                    doc.roundedRect(KENAR, y, alan, basBoyu, 4).fill('#f1f5f9');
                    sutunlar.forEach((i, s) => {
                        const h = boy(basliklar[i], g[s] - 2 * PAY, 'Y', punto, 0);
                        yaz(basliklar[i], xler[s] + PAY, y + (basBoyu - h) / 2, g[s] - 2 * PAY, { yazi: 'Y', punto, renk: R.ikincil, hiza: hizalar[i], aralik: 0 });
                    });
                    y += basBoyu;
                };
                yer(basBoyu + satirBoyu(govde[0]));
                basCiz();
                for (const [n, st] of govde.entries()) {
                    const bag = baglar?.[n];
                    let h = satirBoyu(st);
                    if (h > dip - UST - basBoyu) { // Tek başına sayfayı aşan satır, uzun hücreleri bölünerek yazılır.
                        belge.uzunSatir(sutunlar.map(i => [basliklar[i], st[i]] as [string, string]));
                        continue;
                    }
                    if (y + h > dip) { sayfa(); basCiz(); }
                    sutunlar.forEach((i, s) => {
                        const deger = st[i], ic = g[s] - 2 * PAY;
                        const etiket = tanim[i].etiket;
                        if (etiket && !bosMu(deger)) { etiketCiz(deger, xler[s] + PAY, y + (h - P(punto) - 6) / 2, ic, etiket(deger), punto - 0.4, hizalar[i]); return; }
                        const hh = hucreBoyu(st, i, ic), alt = altYazi(st, i);
                        if (alt) yaz(alt, xler[s] + PAY, y + (h + hh) / 2 + 0.6 - boy(alt, ic, 'N', altPunto, 1), ic, { punto: altPunto, hiza: hizalar[i], aralik: 1, renk: R.soluk });
                        yaz(deger, xler[s] + PAY, y + (h - hh) / 2 + 0.6, ic, { yazi: kalin(st, i), punto, hiza: hizalar[i], aralik: 1.5, renk: bag && s === 0 ? ETIKET.mavi.yazi : bosMu(deger) ? R.soluk : R.metin });
                    });
                    if (bag) baglantilar.push({ sayfa: doc.bufferedPageRange().count - 1, x: KENAR, y, g: alan, h, hedef: `kayit-${bag}` });
                    y += h;
                    cizgi(KENAR, y, KENAR + alan);
                }
                y += 16;
            }
        },
        uzunSatir(alanlar: [string, string][]) {
            for (const [a, d] of alanlar.filter(([, d]) => !bosMu(d))) { belge.altBaslik(a, 40); belge.paragraf(d); }
        },
        /** İmza yerleri yan yana durur, sayfa sonunda bölünmez. */
        imza(kisiler: Imzaci[]) {
            if (!kisiler.length) return;
            const n = Math.min(3, Math.max(kisiler.length, 2)), g = (alan - 24 * (n - 1)) / n;
            const satirlari = (k: Imzaci): [string, Yazi, number, string][] => [
                [temizle(k.ad || k.unvan), 'O', 9.5, R.metin],
                ...[k.ad && k.unvan, k.makam].filter((x): x is string => !!x).map(x => [temizle(x), 'N', 8.5, R.soluk] as [string, Yazi, number, string]),
                ...(k.imza !== undefined ? [[imzaMetni(k.imza), 'N', 8, k.imza ? ETIKET.yesil.yazi : ETIKET.turuncu.yazi] as [string, Yazi, number, string]] : []),
                ...(k.aciklama ? [[temizle(k.aciklama), 'N', 8.5, R.ikincil] as [string, Yazi, number, string]] : []),
            ];
            const sistemde = kisiler.some(k => k.imza !== undefined), siralar = kisiler.flatMap((_, i) => (i % n ? [] : [kisiler.slice(i, i + n)]));
            const boyu = (l: Imzaci[]) => (sistemde ? 14 : 52) + Math.max(...l.map(k => satirlari(k).reduce((t, [s, yazi, punto]) => t + boy(s, g, yazi, punto) + 1, 0)));
            yer(boyu(siralar[0]) + 30);
            belge.altBaslik(kisiler.length > 1 ? 'İmzalar' : 'İmza', boyu(siralar[0]) + 18);
            for (const l of siralar) {
                yer(boyu(l));
                l.forEach((k, j) => {
                    const x = KENAR + j * (g + 24);
                    let ust = y + (sistemde ? 0 : 44);
                    if (!sistemde) cizgi(x, ust - 6, x + Math.min(g, 170), '#94a3b8');
                    for (const [s, yazi, punto, renk] of satirlari(k)) { yaz(s, x, ust, g, { yazi, punto, renk }); ust += boy(s, g, yazi, punto) + 1; }
                });
                y += boyu(l);
            }
        },
        bosluk(n: number) { y += n; },
        sayfa,
        get sayfaSayisi() { return doc.bufferedPageRange().count; },
        get y() { return y; },

        async bitir(): Promise<Buffer> {
            let { count } = doc.bufferedPageRange();
            const ilk = kapak ? 1 : 0;
            for (const b of baglantilar) if (hedefler.has(b.hedef)) { doc.switchToPage(b.sayfa); doc.goTo(b.x, b.y, b.g, b.h, b.hedef); }
            // Kapaklı ve uzun raporda kapağın arkasına içindekiler girer; kısa raporda sayfa israfıdır.
            if (kapak && count - ilk >= 6 && icindekiler.length > 5) {
                doc.addPage();
                const { _pageBuffer: sayfalar, _root } = doc as any;
                for (const dizi of [sayfalar, _root.data.Pages.data.Kids]) dizi.splice(ilk, 0, dizi.pop());
                count++;
                yaz('İçindekiler', KENAR, UST, alan, { yazi: 'K', punto: 17, aralik: 0 });
                // Bulgular da sayfasıyla yazılır; tek sayfaya sığmayacak kadar çoksa yalnızca bölümler kalır.
                const boyu = (l: typeof icindekiler) => l.reduce((t, b) => t + (b.alt ? 16 : 30), 40);
                const liste = boyu(icindekiler) < dip - UST ? icindekiler : icindekiler.filter(b => !b.alt);
                let iy = UST + 40;
                for (const [n, b] of liste.entries()) {
                    const [girinti, punto, renk, yazi] = b.alt ? [14, 9, R.ikincil, 'N' as Yazi] : [0, 10, R.metin, 'O' as Yazi];
                    yaz(b.baslik, KENAR + girinti, iy, alan - 60 - girinti, { yazi, punto, renk, tek: true, aralik: 0 });
                    yaz(String(b.sayfa + 1), G - KENAR - 40, iy, 40, { yazi, punto, renk: R.soluk, hiza: 'right', aralik: 0 });
                    doc.goTo(KENAR, iy - 2, alan, b.alt ? 16 : 20, b.hedef);
                    iy += b.alt ? 16 : 21;
                    if (!b.alt && !liste[n + 1]?.alt) { cizgi(KENAR, iy, G - KENAR); iy += 9; }
                    if (b.alt && !liste[n + 1]?.alt) iy += 9;
                }
            }
            for (let i = 0; i < count; i++) {
                doc.switchToPage(i);
                if (filigran) {
                    doc.save().opacity(0.05).rotate(-35, { origin: [G / 2, Y / 2] });
                    yaz(filigran, 0, Y / 2 - 30, G, { yazi: 'K', punto: 44, renk: '#0f172a', hiza: 'center' });
                    doc.restore();
                }
                if (i < ilk) continue;
                doc.image(logo, KENAR, 30, { fit: [104, 28], valign: 'center' });
                yaz(temizle(ad), KENAR + 130, kayit ? 31 : 37, alan - 130, { yazi: 'Y', punto: 9, hiza: 'right', tek: true, aralik: 0 });
                if (kayit) yaz(temizle(kayit), KENAR + 130, 45, alan - 130, { punto: 8, renk: R.soluk, hiza: 'right', tek: true, aralik: 0 });
                cizgi(KENAR, 70, G - KENAR);
                cizgi(KENAR, Y - 42, G - KENAR);
                yaz(ORG.confidentiality, KENAR, Y - 33, alan / 3, { punto: 7.5, renk: R.soluk, tek: true, aralik: 0 });
                yaz(temizle(birim), KENAR + alan / 3, Y - 33, alan / 3, { punto: 7.5, renk: R.soluk, hiza: 'center', tek: true, aralik: 0 });
                yaz(`Sayfa ${i + 1} / ${count}`, KENAR + (alan * 2) / 3, Y - 33, alan / 3, { punto: 7.5, renk: R.soluk, hiza: 'right', tek: true, aralik: 0 });
            }
            return new Promise((tamam, hata) => { doc.on('end', () => tamam(Buffer.concat(parcalar))); doc.on('error', hata); doc.end(); });
        },
    };
    return belge;
}
