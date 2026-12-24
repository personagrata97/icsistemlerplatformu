export interface Bolum { baslik: string | null; metin: string }

const EN_UZUN = 1500;
const MADDE = /^\s*((?:geçici\s+|ek\s+)?madde\s+\d+(?:\s*\/\s*[a-zçğıöşü])?)(?=\s*[-–—:.(]|\s*$)/;

/** Uzun metni cümle ya da satır sonundan böler. */
function parcala(metin: string): string[] {
    const parcalar: string[] = [];
    let kalan = metin.trim();
    while (kalan.length > EN_UZUN) {
        const pencere = kalan.slice(0, EN_UZUN);
        const son = Math.max(pencere.lastIndexOf('\n'), pencere.lastIndexOf('. ') + 1);
        const kes = son > EN_UZUN / 2 ? son : EN_UZUN;
        parcalar.push(kalan.slice(0, kes).trim());
        kalan = kalan.slice(kes).trim();
    }
    return kalan ? [...parcalar, kalan] : parcalar;
}

/** Metni maddelerine ayırır; maddesi olmayan belge paragraflardan oluşan bölümlere ayrılır. */
export function bolumlereAyir(metin: string): Bolum[] {
    const bolumler: { baslik: string | null; satirlar: string[] }[] = [{ baslik: null, satirlar: [] }];
    for (const satir of metin.normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
        const madde = MADDE.exec(satir.toLocaleLowerCase('tr-TR'))?.[1];
        if (madde) bolumler.push({ baslik: madde.replace(/\s+/g, ' ').replace(/(^|\s)\S/g, h => h.toLocaleUpperCase('tr-TR')), satirlar: [] });
        bolumler[bolumler.length - 1].satirlar.push(satir.trim());
    }
    return bolumler.flatMap(b => parcala(b.satirlar.join('\n').replace(/\n{3,}/g, '\n\n')).filter(m => m.length > 30).map(m => ({ baslik: b.baslik, metin: m })));
}

const ANLAMSIZ = new Set('için veya ile olan olarak bir bu şu her daha gibi kadar göre ise değil tarafından ilgili sonra önce ancak hem ayrıca edilen yapılan bulunan üzere dair birim denetim bulgu tespit'.split(' '));
/** Türkçe eklerin etkisini azaltmak için kelimenin ilk altı harfi karşılaştırılır. */
export const kokler = (metin: string) => metin.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşüâîû]+/g, ' ').split(' ')
    .filter(k => k.length >= 3 && !ANLAMSIZ.has(k)).map(k => k.slice(0, 6));

/** Aranan kelimelerin az geçenine daha çok ağırlık verir (BM25). Kelimelerin en az üçte biri geçmeyen bölüm getirilmez. */
export function enUygunlar<T extends { metin: string }>(sorgu: string, bolumler: T[], adet = 8): T[] {
    const aranan = [...new Set(kokler(sorgu))];
    if (!aranan.length || !bolumler.length) return [];
    const belgeler = bolumler.map(b => { const k = kokler(b.metin), sayi = new Map<string, number>(); k.forEach(x => sayi.set(x, (sayi.get(x) ?? 0) + 1)); return { b, uzunluk: k.length, sayi }; });
    const ortalama = belgeler.reduce((t, x) => t + x.uzunluk, 0) / belgeler.length || 1;
    const agirlik = new Map(aranan.map(k => { const n = belgeler.filter(x => x.sayi.has(k)).length; return [k, Math.log(1 + (belgeler.length - n + 0.5) / (n + 0.5))]; }));
    const enAz = Math.max(1, Math.ceil(Math.min(aranan.length, 12) / 3));
    return belgeler.map(({ b, uzunluk, sayi }) => {
        const gecen = aranan.filter(k => sayi.has(k));
        const puan = gecen.reduce((t, k) => { const f = sayi.get(k)!; return t + agirlik.get(k)! * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * uzunluk / ortalama)); }, 0);
        return { b, puan: gecen.length >= enAz ? puan : 0 };
    }).filter(x => x.puan > 0).sort((x, y) => y.puan - x.puan).slice(0, adet).map(x => x.b);
}
