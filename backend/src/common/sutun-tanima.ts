/**
 * Dosyalardaki sütun adlarının tanınması.
 * Aynı anlama gelen yazımlar kendiliğinden eşleşir; benzeyen ama kesin olmayan ad yalnızca önerilir, kararı kullanıcı verir.
 */

/** Yazım farkı yaratmayan biçim: harf büyüklüğü, Türkçe karakter, noktalama ve parantez içindeki birim atılır. */
export const sade = (metin: string) => harfler(metin).replace(/[^a-z0-9]/g, '');
const harfler = (metin: string) => metin.toLocaleLowerCase('tr-TR').replace(/\((tl|try|₺|ay|gün|%)\)/g, '').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const ES_SOZCUKLER: Record<string, string[]> = {
    no: ['numarasi', 'numara', 'nosu', 'nu', 'num', 'nr', 'id', 'idsi'],
    sozlesme: ['kontrat', 'akit', 'sozlesmenin', 'sozlesmesi'],
    tutar: ['tutari', 'bedel', 'bedeli'],
    tarih: ['tarihi', 'trh'],
    tur: ['turu', 'tip', 'tipi'],
    unvan: ['unvani'],
    ad: ['adi', 'isim', 'ismi'],
    musteri: ['musterinin', 'musterisi'],
    sube: ['subesi'], bolge: ['bolgesi'], taksit: ['taksidi'], vade: ['vadesi'],
};
const KARSILIK = new Map(Object.entries(ES_SOZCUKLER).flatMap(([asil, esler]) => esler.map(e => [e, asil] as const)));
/** Anlamı değiştirmeyen sözcükler */
const ATLANAN = new Set(['tl', 'try', 've', 'veya']);

/** Eş anlamlı sözcükler tek biçime çevrilmiş ad: "SOZLESME_NUMARASI", "Sözleşme Nu", "KontratNo" → "sozlesmeno" */
export function kanonik(metin: string): string {
    const sozcukler = harfler(metin.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')).split(/[^a-z0-9]+/).filter(s => s && !ATLANAN.has(s));
    const ad = sozcukler.map(s => KARSILIK.get(s) ?? s).join('');
    return ad.replace(/(?<=.{3})(numarasi|numara|nosu)$/, 'no').replace(/(?<=.{3})tarihi$/, 'tarih').replace(/(?<=.{3})tutari$/, 'tutar');
}

/** İki ad arasındaki yazım farkı: eklenen, silinen, değişen ya da yer değiştiren harf sayısı */
function fark(a: string, b: string): number {
    const t = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) t[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            t[i][j] = Math.min(t[i - 1][j] + 1, t[i][j - 1] + 1, t[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) t[i][j] = Math.min(t[i][j], t[i - 2][j - 2] + 1);
        }
    }
    return t[a.length][b.length];
}

/** 0 ile 1 arasında benzerlik. Kısa adlarda tek harf bile anlamı değiştirdiği için yazım farkı aranmaz. */
export function benzerlik(a: string, b: string): number {
    if (a === b) return 1;
    const [kisa, uzun] = a.length <= b.length ? [a, b] : [b, a];
    if (kisa.length < 4) return 0;
    const yazim = kisa.length >= 5 ? 1 - fark(a, b) / uzun.length : 0;
    // "Sözleşme" adı "Sözleşme No"nun kısaltılmışı olabilir; numara en olası karşılıktır.
    const kisaltma = uzun === `${kisa}no` ? 0.86 : uzun.startsWith(kisa) ? 0.5 + 0.35 * (kisa.length / uzun.length) : 0;
    return Math.max(yazim >= 0.8 ? yazim : 0, kisaltma);
}

export type EslesmeSekli = 'KESIN' | 'KAYITLI' | 'SECILEN' | 'ONERI' | null;
export interface SutunEslesmesi {
    /** Dosyadaki ad */
    baslik: string;
    alan: string | null;
    nasil: EslesmeSekli;
    ornek: string;
}
interface TanimliSutun { alan: string; ad: string; esAdlar?: string[] }

export const kesinAlan = (sutunlar: TanimliSutun[], baslik: string): string | null => {
    const adlariyla = (ceviri: (m: string) => string) => {
        const aranan = ceviri(baslik);
        // Asıl ad, eş addan önce gelir: "Planlanan Teslim Tarihi" varken "Teslim Tarihi" karışmaz.
        return aranan ? sutunlar.find(s => ceviri(s.ad) === aranan) ?? sutunlar.find(s => s.esAdlar?.some(a => ceviri(a) === aranan)) : undefined;
    };
    return (adlariyla(sade) ?? adlariyla(kanonik))?.alan ?? null;
};

/**
 * Dosyanın sütunlarını sistemdeki alanlara bağlar. Öncelik: kullanıcının bu dosya için seçimi, kesin ad, daha önce kaydedilmiş seçim, benzerlik.
 * uyuyor: örnek değerlerin o alana yazılıp yazılamayacağı. Değere bakarak eşleştirme yapılmaz, yalnızca uymayan öneri elenir.
 */
export function sutunlariEslestir(
    sutunlar: TanimliSutun[], basliklar: { baslik: string; ornekler: string[] }[],
    { secilen = {}, kayitli = {}, uyuyor }: { secilen?: Record<string, string>; kayitli?: Record<string, string>; uyuyor: (alan: string, ornekler: string[]) => boolean },
): SutunEslesmesi[] {
    const sonuc: SutunEslesmesi[] = basliklar.map(b => ({ baslik: b.baslik, alan: null, nasil: null, ornek: b.ornekler[0] ?? '' }));
    const kullanilan = new Set<string>();
    const bitti = new Set<number>();
    const bagla = (i: number, alan: string | null, nasil: EslesmeSekli) => {
        if (alan && (kullanilan.has(alan) || !sutunlar.some(s => s.alan === alan))) return;
        Object.assign(sonuc[i], { alan, nasil });
        bitti.add(i);
        if (alan) kullanilan.add(alan);
    };
    basliklar.forEach(({ baslik }, i) => { if (secilen[baslik] !== undefined) bagla(i, secilen[baslik] || null, 'SECILEN'); });
    basliklar.forEach(({ baslik }, i) => { const k = sade(baslik); if (!bitti.has(i) && kayitli[k] !== undefined) bagla(i, kayitli[k] || null, 'KAYITLI'); });
    basliklar.forEach(({ baslik }, i) => { const alan = bitti.has(i) ? null : kesinAlan(sutunlar, baslik); if (alan) bagla(i, alan, 'KESIN'); });

    const adaylar = basliklar.flatMap(({ baslik, ornekler }, i) => (bitti.has(i) ? [] : sutunlar.filter(s => !kullanilan.has(s.alan)).flatMap(s => {
        const puan = Math.max(...[s.ad, ...(s.esAdlar ?? [])].map(a => benzerlik(kanonik(baslik), kanonik(a))));
        return puan >= 0.65 && uyuyor(s.alan, ornekler) ? [{ i, alan: s.alan, puan }] : [];
    }))).sort((a, b) => b.puan - a.puan);
    for (const a of adaylar) {
        if (bitti.has(a.i) || kullanilan.has(a.alan)) continue;
        // Aynı güçte iki aday varsa hangisi olduğu bilinemez; seçim kullanıcıya bırakılır.
        if (adaylar.some(b => b !== a && b.i === a.i && !kullanilan.has(b.alan) && a.puan - b.puan < 0.03)) continue;
        bagla(a.i, a.alan, 'ONERI');
    }
    return sonuc;
}
