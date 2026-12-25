import type { InceleSonucu, OrneklemDetayi } from './orneklem-api';
import { YONTEMLER, type OrneklemeYontemi } from './sampling-yontemleri';

export const yontemAdi = (y: string) => YONTEMLER[y as OrneklemeYontemi]?.ad ?? y;
export const YONTEM_SECENEKLERI = Object.entries(YONTEMLER).map(([value, { ad }]) => ({ value, label: ad }));
export const GUVEN_DUZEYLERI = [90, 95, 99].map(d => ({ value: String(d), label: `%${d}` }));

/** backend/src/audit/sampling/orneklem-sonucu.ts ile aynı tutulur. */
export const KANAATLER = [
    { value: 'Kabul', label: 'Güvenilebilir' },
    { value: 'Şartlı Kabul', label: 'Koşullu güvenilebilir' },
    { value: 'Red', label: 'Güvenilemez' },
];
export const kanaatAdi = (k?: string | null) => KANAATLER.find(x => x.value === k)?.label ?? '-';
export const INCELEME_SONUCU: Record<InceleSonucu, string> = { UYGUN: 'Uygun', AYKIRI: 'Aykırı', INCELENEMEDI: 'İncelenemedi' };

const TARAMA_SONUCU = 'Kural Kontrol Sonucu', TARAMA_IHLALI = 'Tespit Edilen Kural İhlali';
export const TARAMA_SUTUNLARI = [TARAMA_SONUCU, TARAMA_IHLALI, 'Eksik Veri'];
const TARAMA_ADI: Record<string, string> = { AYKIRI: 'Aykırı', UYGUN: 'Uygun', 'VERİ EKSİK': 'Bilgisi eksik' };
/** Sistemdeki kayıtlarda kural taramasının bulduğu sonuç; dosyadan gelen kayıtta null */
export function taramaSonucu(veri: Record<string, unknown>) {
    const ham = veri[TARAMA_SONUCU];
    if (typeof ham !== 'string' || !(ham in TARAMA_ADI)) return null;
    return { ad: TARAMA_ADI[ham], sonuc: ham === 'VERİ EKSİK' ? null : ham as 'AYKIRI' | 'UYGUN', aciklama: ham === 'AYKIRI' ? String(veri[TARAMA_IHLALI] ?? '').slice(0, 2000) : '' };
}
const SUTUN_ONEMI: [RegExp, number][] = [
    [/kimlik|tckn|vkn|telefon|gsm|e-?posta|iban|adres/, 5],
    [/^(id|no|kod)$|(sözleşme|müşteri|işlem|hareket|dosya|kayıt|fiş|belge|dekont|talep|bulgu).*(no|kodu?|numarası|id)$/, 80],
    [/tutar|bedel|bakiye|ücret|\(tl\)/, 70],
    [/ad soyad|ünvan|unvan|adı$/, 65],
    [/tarih/, 55],
    [/gecikme|vade|durum/, 50],
    [/tür|tip|şube|birim|bölge/, 45],
];

/**
 * Belgeye önce hangi sütunların gireceğini belirler: tarama sonucu, seçimde kullanılan sütunlar, kaydı tanıtan numara, tutar, ad ve tarih.
 * Bütün kayıtlarda boş sütun hiç, bütün kayıtlarda aynı olan ve kişisel bilgi taşıyan sütun en son önerilir.
 */
export function onerilenSutunlar({ parametreler: p, kayitlar: secilen }: OrneklemDetayi, enCok = 9): string[] {
    const kayitlar = secilen.map(k => k.veri);
    const secimde = new Set([p.grupKolonu, p.tutarKolonu, ...(p.kurallar ?? []).map(k => k.column)]);
    const puan = (ad: string) => {
        const degerler = new Set(kayitlar.map(k => (bosMu(k[ad]) ? '' : String(k[ad]))));
        if (degerler.size === 1 && degerler.has('')) return 0;
        if (TARAMA_SUTUNLARI.includes(ad)) return 100;
        if (secimde.has(ad)) return 90;
        const temel = SUTUN_ONEMI.find(([desen]) => desen.test(ad.toLocaleLowerCase('tr-TR')))?.[1] ?? 20;
        return kayitlar.length > 3 && degerler.size === 1 ? Math.min(temel, 10) : temel;
    };
    const adlar = kayitlar.length ? Object.keys(kayitlar[0]) : [];
    const onerilen = new Set(adlar.map((ad, i) => ({ ad, i, p: puan(ad) })).filter(k => k.p > 5).sort((a, b) => b.p - a.p || a.i - b.i).slice(0, enCok).map(k => k.ad));
    return adlar.filter(ad => onerilen.has(ad));
}

const bosMu = (d: unknown) => d === null || d === undefined || d === '';
export const adet = (d: unknown) => (bosMu(d) ? '-' : Number(d).toLocaleString('tr-TR'));
export const yuzde = (d: unknown) => (bosMu(d) ? '-' : `%${Number(d).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`);
const TUTAR = /tutar|bedel|ücret|bakiye|\(tl\)/i;
/** Tutar sütunundaki değer sayı olarak; başka sütunda ya da sayı değilse null */
export const tutarDegeri = (d: unknown, sutun: string) => (TUTAR.test(sutun.toLocaleLowerCase('tr-TR')) ? sayiCoz(d) : null);
/** Tutar sütunları iki ondalıkla, diğer sayılar (yıl, kayıt no gibi) ayraçsız gösterilir. */
export const hucre = (d: unknown, sutun = '') => {
    if (bosMu(d)) return '-';
    // Dosyadan metin olarak gelen "408000,00" gibi tutarlar da aynı biçimde yazılır.
    const tutar = tutarDegeri(d, sutun);
    if (typeof d !== 'number' && tutar === null) return String(d);
    return tutar !== null
        ? tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : (d as number).toLocaleString('tr-TR', { maximumFractionDigits: 4, useGrouping: false });
};

/** "1.234,56", "1,234.56", "1234.5" yazımlarını sayıya çevirir; sayı değilse null. */
export function sayiCoz(ham: unknown): number | null {
    if (typeof ham === 'number') return Number.isFinite(ham) ? ham : null;
    let s = String(ham ?? '').replace(/[\s\u00A0₺%]|TL|TRY/gi, '');
    if (!/^[+-]?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    const nokta = s.lastIndexOf('.');
    const virgul = s.lastIndexOf(',');
    if (nokta >= 0 && virgul >= 0) s = virgul > nokta ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (virgul >= 0) s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

/** Kaydı tanıtan sütun: numara ya da kod taşıyan ilk sütun, yoksa ilk sütun */
export const kayitAdi = (veri: Record<string, unknown>): string => {
    const adlar = Object.keys(veri);
    const sutun = adlar.find(k => /(^|\s)(no|numarası|kodu?|id)$/i.test(k.trim())) ?? adlar[0];
    return sutun ? `${sutun} ${hucre(veri[sutun], sutun)}` : '';
};
