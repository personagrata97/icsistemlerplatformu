import { DENETIM } from './denetim-durumu';
/** Örnekleme ekranlarının ortak tanımları. Hesap ve seçim sunucuda yapılır. */

export const ORNEKLEME_YONTEMLERI = [
    { value: 'Rastgele', label: 'Basit Rastgele', aciklama: 'Her kaydın seçilme olasılığı eşittir.', istatistiksel: true },
    { value: 'Sistematik', label: 'Sistematik', aciklama: 'Rastgele bir başlangıçtan sonra eşit aralıklarla kayıt seçilir.', istatistiksel: true },
    { value: 'Tabakalı', label: 'Tabakalı', aciklama: 'Evren seçtiğiniz kolona göre gruplanır; her gruptan evrendeki payı kadar kayıt seçilir.', istatistiksel: true },
    { value: 'Küme', label: 'Küme', aciklama: 'Seçtiğiniz kolondaki kümelerden (şube, dönem gibi) bazıları rastgele seçilir ve bu kümelerin bütün kayıtları alınır.', istatistiksel: false },
    { value: 'Parasal Birim', label: 'Parasal Birim', aciklama: 'Kaydın seçilme olasılığı tutarıyla orantılıdır; yüksek tutarlı kayıtlar öne çıkar.', istatistiksel: false },
    { value: 'Yargısal', label: 'Yargısal', aciklama: 'Kayıtlar belirlediğiniz filtre ve sıralamaya göre seçilir. Sonuç evrene genellenemez.', istatistiksel: false },
];

/** Eski kayıtlardaki yöntem adlarını güncel tanımla eşler. */
export const yontemBul = (yontem?: string) => {
    const ad = yontem === 'Katmanlı' ? 'Tabakalı' : yontem === 'MUS' ? 'Parasal Birim' : yontem;
    return ORNEKLEME_YONTEMLERI.find(y => y.value === ad);
};

export const GUVEN_DUZEYLERI = [90, 95, 99].map(d => ({ value: String(d), label: `%${d}` }));

/** Sunucunun örneklem işlemine izin verdiği denetim durumları */
export const ORNEKLEME_ACIK_DURUMLAR: string[] = [DENETIM.TASLAK, DENETIM.PLANLANDI, DENETIM.SAHADA];

export const KANAATLER = [
    { value: 'Kabul', label: 'Kontrole güvenilebilir' },
    { value: 'Şartlı Kabul', label: 'Koşullu güvenilebilir' },
    { value: 'Red', label: 'Kontrole güvenilemez' },
];
export const kanaatAdi = (k?: string | null) => KANAATLER.find(x => x.value === k)?.label ?? '-';

export interface Orneklem {
    id: string;
    auditId: string;
    audit?: { id: string; title: string; auditCode?: string; status?: string };
    title: string;
    method: string;
    populationSize: number;
    sampleSize: number;
    confidenceLevel?: number | string | null;
    errorRate?: number | string | null;
    expectedErrorRate?: number | string | null;
    status: string;
    selectedItems?: string | null;
    testResult?: string | null;
    deviationsFound?: number | null;
    conclusions?: string | null;
    notes?: string | null;
    observedDeviationRate?: number | string | null;
    upperDeviationRate?: number | string | null;
    precisionRate?: number | string | null;
    projectedPopulationErrors?: number | null;
    sampleAdequacy?: string | null;
    findingId?: string | null;
    populationWorkpaperId?: string | null;
    secimParametreleri?: string | null;
    creatorName?: string | null;
    created_at: string;
}

export const secimKaynagi = (o: Orneklem): 'DOSYA' | 'VERITABANI' | null => {
    try { return o.secimParametreleri ? JSON.parse(o.secimParametreleri).kaynak ?? null : null; } catch { return null; }
};

/** Dosyadan seçilen örneklemde sonuç girilene kadar sapma sayısı bilinmez. */
export const sapmaBelli = (o: Orneklem) => o.status !== 'Seçildi' || secimKaynagi(o) === 'VERITABANI';

export const secilenKayitlar = (o: Orneklem): Record<string, unknown>[] => {
    try {
        const liste = o.selectedItems ? JSON.parse(o.selectedItems) : [];
        return Array.isArray(liste) ? liste.filter(k => k && typeof k === 'object') : [];
    } catch { return []; }
};

/** Seçimde kullanılan kolonlar: tabaka ya da küme, tutar, süzgeç ve sıralama */
const secimKolonlari = (o: Orneklem): string[] => {
    try {
        const p = o.secimParametreleri ? JSON.parse(o.secimParametreleri) : {};
        return [p.grupKolonu, p.tutarKolonu, ...(p.kurallar ?? []).map((k: { column: string }) => k.column)].filter(Boolean);
    } catch { return []; }
};

const SONUC_KOLONLARI = ['Kural Kontrol Sonucu', 'Tespit Edilen Kural İhlali', 'Eksik Veri'];
const KOLON_ONEMI: [RegExp, number][] = [
    [/kimlik|tckn|vkn|telefon|gsm|e-?posta|iban|adres/, 5],
    [/^(id|no|kod)$|(sözleşme|müşteri|işlem|hareket|dosya|kayıt|fiş|belge|dekont|talep|bulgu).*(no|kodu?|numarası|id)$/, 80],
    [/tutar|bedel|bakiye|ücret|\(tl\)/, 70],
    [/ad soyad|ünvan|unvan|adı$/, 65],
    [/tarih/, 55],
    [/gecikme|vade|durum/, 50],
    [/tür|tip|şube|birim|bölge/, 45],
];

/**
 * Belgeye önce hangi kolonların gireceğini belirler: test sonucu, seçimde kullanılan kolonlar, kaydı tanıtan numara, tutar, ad ve tarih.
 * Bütün kayıtlarda boş kolon hiç, bütün kayıtlarda aynı olan ve kişisel bilgi taşıyan kolon en son önerilir.
 */
export function onerilenKolonlar(o: Orneklem, kayitlar: Record<string, unknown>[], enCok = 9): string[] {
    const secimde = new Set(secimKolonlari(o));
    const puan = (ad: string) => {
        const degerler = new Set(kayitlar.map(k => (bosMu(k[ad]) ? '' : String(k[ad]))));
        if (degerler.size === 1 && degerler.has('')) return 0;
        if (SONUC_KOLONLARI.includes(ad)) return 100;
        if (secimde.has(ad)) return 90;
        const temel = KOLON_ONEMI.find(([desen]) => desen.test(ad.toLocaleLowerCase('tr-TR')))?.[1] ?? 20;
        return kayitlar.length > 3 && degerler.size === 1 ? Math.min(temel, 10) : temel;
    };
    const adlar = kayitlar.length ? Object.keys(kayitlar[0]) : [];
    const secilen = new Set(adlar.map((ad, i) => ({ ad, i, p: puan(ad) })).filter(k => k.p > 5).sort((a, b) => b.p - a.p || a.i - b.i).slice(0, enCok).map(k => k.ad));
    return adlar.filter(ad => secilen.has(ad));
}

const bosMu = (d: unknown) => d === null || d === undefined || d === '';
export const adet = (d: unknown) => (bosMu(d) ? '-' : Number(d).toLocaleString('tr-TR'));
export const yuzde = (d: unknown) => (bosMu(d) ? '-' : `%${Number(d).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`);
/** Tutar kolonları iki ondalıkla, diğer sayılar (yıl, kayıt no gibi) ayraçsız gösterilir. */
export const hucre = (d: unknown, kolon = '') => {
    if (bosMu(d)) return '-';
    if (typeof d !== 'number') return String(d);
    return /tutar|bedel|ücret|bakiye|\(tl\)/i.test(kolon.toLocaleLowerCase('tr-TR'))
        ? d.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : d.toLocaleString('tr-TR', { maximumFractionDigits: 4, useGrouping: false });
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

export interface EvrenKolonu { ad: string; tur: 'sayi' | 'tarih' | 'metin'; degerler: string[] | null; toplam: number | null }

/** Dosyayı sunucuyla aynı kurallarla okur; yalnızca kolon seçeneklerini göstermek içindir. */
export async function evrenDosyasiniOku(dosya: File): Promise<{ kayitSayisi: number; kolonlar: EvrenKolonu[] }> {
    const XLSX = await import('xlsx');
    const kitap = /\.csv$/i.test(dosya.name)
        ? XLSX.read((await dosya.text()).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(await dosya.arrayBuffer(), { type: 'array', cellDates: true });
    const sayfa = kitap.Sheets[kitap.SheetNames[0]];
    const satirlar = sayfa ? XLSX.utils.sheet_to_json<Record<string, unknown>>(sayfa, { defval: '', raw: true }) : [];
    if (satirlar.length === 0) throw new Error('Dosyada veri satırı bulunamadı.');

    const iki = (n: number) => String(n).padStart(2, '0');
    const metne = (d: unknown) => {
        if (!(d instanceof Date)) return String(d ?? '');
        const t = new Date(Math.round(d.getTime() / 60000) * 60000);
        return `${iki(t.getDate())}.${iki(t.getMonth() + 1)}.${t.getFullYear()}`;
    };
    const kolonlar = Object.keys(satirlar[0]).map((ad): EvrenKolonu => {
        const farkli = new Set<string>();
        let dolu = 0, sayi = 0, tarih = 0, toplam = 0;
        for (const satir of satirlar) {
            const metin = metne(satir[ad]);
            if (metin === '') continue;
            dolu++;
            if (farkli.size <= 100) farkli.add(metin);
            if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(metin)) { tarih++; continue; }
            const n = sayiCoz(satir[ad]);
            if (n !== null) { sayi++; if (n > 0) toplam += n; }
        }
        const tur = dolu > 0 && sayi >= dolu * 0.8 ? 'sayi' : dolu > 0 && tarih >= dolu * 0.8 ? 'tarih' : 'metin';
        return {
            ad, tur, toplam: tur === 'sayi' ? toplam : null,
            degerler: farkli.size <= 100 ? [...farkli].sort((a, b) => a.localeCompare(b, 'tr-TR', { numeric: true })) : null,
        };
    });
    return { kayitSayisi: satirlar.length, kolonlar };
}
