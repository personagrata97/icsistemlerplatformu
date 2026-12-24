/**
 * Müşteri adlarını yaptırım listelerindeki adlarla karşılaştırır.
 * Adlar kelime kelime eşlenir: kelime sırası, Türkçe harf ve Latin harflerine çevrim farkı (Osama - Usame) sonucu değiştirmez.
 */
export type EslesmeTuru = 'KIMLIK' | 'TAM' | 'TAKMA_AD' | 'FONETIK' | 'BULANIK';
export interface ListeAdi { ad: string; zayif?: boolean }
export interface ListeKaydi {
    id: string;
    /** Gemi ve uçaklar kişilerle karşılaştırılmaz. */
    tur?: string;
    ad: string;
    digerAdlar: ListeAdi[];
    /** 1937-04-28, 1937 ya da 1935/1940 */
    dogumTarihleri: string[];
    kimlikler: string[];
}
export interface AranacakKisi { ad: string; tuzel?: boolean; dogumTarihi?: Date | null; kimlikler?: (string | null | undefined)[] }
export interface Aday { id: string; skor: number; tur: EslesmeTuru; eslesenAd: string }

const HARFLER: Record<string, string> = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ə: 'e', þ: 'th', ð: 'd' };
/** Adı ayırt etmeyen ekler: şirket türleri, ünvanlar ve Arapça ad ekleri */
const SAYILMAYAN = new Set(('DR AV PROF DOC HACI HAJI HAJJ MULLAH MOLLA SHEIKH SHAYKH SEYH SEYIT SAYYID MR MRS '
    + 'LTD LIMITED STI SIRKETI AS ANONIM INC LLC CORP CO COMPANY GMBH AG SA SARL SRL BV NV PLC PJSC JSC OAO OOO ZAO AO FZE FZCO VE AND THE OF '
    + 'AL EL UL AR AS ASH AD AN BIN BEN IBN BINT ABD').split(' '));

/** Büyük harfli, yalnızca A-Z ve rakamdan oluşan ad. Latin harfi olmayan adlar boş döner. */
export function adiSadelestir(ad: string): string {
    return (ad || '')
        .toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/[ıøłđßæœəþð]/g, h => HARFLER[h])
        .toUpperCase().replace(/['’ʼ`´]/g, '').replace(/\bA\s?\.\s?S\b\.?/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
}

/** Karşılaştırılacak kelimeler. Abdul Rahman, Abdulrahman ve Abdurrahman aynı kelimeye iner. Baş harf, yanında iki kelime varsa atlanır; rakam her zaman ayırt edicidir. */
export function kelimeler(ad: string): string[] {
    const hepsi = adiSadelestir(ad)
        .replace(/\b(?:ABDUL|ABDEL|ABDAL|ABDOUL|ABDUR|ABDAR|ABD (?:AL|EL|UL|AR)) ?(?=[A-Z]{3})/g, 'ABDUL')
        .split(' ').filter((k, _, tumu) => k && (/^\d$/.test(k) || k.length > 1 || tumu.filter(t => t.length > 1 && !SAYILMAYAN.has(t)).length < 2));
    const kalan = hepsi.filter(k => !SAYILMAYAN.has(k));
    return kalan.length ? kalan : hepsi;
}

/** Aynı adın farklı çevrimlerini tek yazıma indirir. */
export function sesiYaz(kelime: string): string {
    if (/\d/.test(kelime)) return kelime;
    if (/^M[AEOU]?[UOEA]?H?[AEO]?M+[EAI][DT]$/.test(kelime) && kelime.length > 4) return 'MUHAMED';
    if (/^H[OU]+S+[AEIY]+N$/.test(kelime)) return 'HUSEIN';
    if (/^[YJ][OU]+S+[EUOI]+[FP]H?$/.test(kelime)) return 'IUSUF';
    return kelime
        .replace(/^ABDUL(?=R)/, 'ABDU').replace(/D?JH?|DZH/g, 'C').replace(/SCH|SH/g, 'S').replace(/TCH|CH/g, 'C').replace(/PH/g, 'F').replace(/[KG]H/g, m => (m === 'KH' ? 'H' : 'G'))
        .replace(/ZH/g, 'Z').replace(/([TD])H/g, '$1').replace(/CK/g, 'K').replace(/Q/g, 'K').replace(/W/g, 'V').replace(/X/g, 'KS')
        .replace(/OU|OO/g, 'U').replace(/Y/g, 'I').replace(/I+E|EE/g, 'I').replace(/(?<=[AEIOU])HI*$/, '')
        .replace(/(.)\1+/g, '$1').replace(/OF$/, 'OV');
}

/** İki kelimenin harf farkına göre benzerliği (0-100). */
export function harfBenzerligi(a: string, b: string): number {
    if (a === b) return 100;
    const uzun = Math.max(a.length, b.length);
    let onceki = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const satir = [i];
        for (let j = 1; j <= b.length; j++) satir[j] = Math.min(onceki[j] + 1, satir[j - 1] + 1, onceki[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        onceki = satir;
    }
    return Math.round((1 - onceki[b.length] / uzun) * 100);
}

const iskelet = (s: string) => s.replace(/[AEIOUY]/g, '');

/** Uzun adlarda tek kelimenin daha çok bozulması bütün adı düşürmesin diye verilen kısmi puan. İki üç kelimelik adı eşiğin üstüne taşımaz. */
const KISMI = 45;
/** Aynı ses 96; yalnızca ünlüsü farklı yazım 88; tek harf farkı kelime uzunluğuna göre. */
function kelimePuani(sesA: string, sesB: string): number {
    if (sesA === sesB) return 96;
    if (Math.abs(sesA.length - sesB.length) > 2) return 0;
    const benzerlik = harfBenzerligi(sesA, sesB);
    if (benzerlik >= 80) return benzerlik;
    const i = iskelet(sesA);
    return i.length >= 2 && benzerlik >= 60 && i === iskelet(sesB) ? 88 : benzerlik >= 70 ? KISMI : 0;
}

/** Fazladan kelime (baba adı, ikinci ad) puanı az düşürür. */
const FAZLA_KELIME = 0.2;
interface AdDizisi { kelimeler: string[]; sesler: string[]; bitisik: string; sayi: number; zayif: boolean; ad: string; kayit: number; asil: boolean }

const gunleriOku = (t: string): [string, string] => {
    const [bas, son = bas] = t.split('/');
    return [bas, son];
};

/** 1 uyuyor, 0 belli değil, -1 uymuyor. Listelerde yaklaşık tarih bulunduğundan bir yıllık fark uyuşmazlık sayılmaz. */
export function dogumUyumu(kisi: Date | null | undefined, liste: string[]): 1 | 0 | -1 {
    if (!kisi || !liste.length) return 0;
    const gun = kisi.toISOString().slice(0, 10);
    const yil = kisi.getUTCFullYear();
    if (liste.includes(gun)) return 1;
    return liste.some(t => { const [bas, son] = gunleriOku(t); return yil >= Number(bas.slice(0, 4)) - 1 && yil <= Number(son.slice(0, 4)) + 1; }) ? 0 : -1;
}

export function tcknGecerli(no: string): boolean {
    if (!/^[1-9]\d{10}$/.test(no)) return false;
    const h = [...no].map(Number);
    const tek = h[0] + h[2] + h[4] + h[6] + h[8], cift = h[1] + h[3] + h[5] + h[7];
    return (((tek * 7 - cift) % 10) + 10) % 10 === h[9] && h.slice(0, 10).reduce((t, x) => t + x, 0) % 10 === h[10];
}
export const kimligiSadelestir = (no: string | null | undefined) => (no ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Listelerin aramaya hazır hali. Bir kez kurulur, bütün müşteriler için kullanılır. */
export class ListeDizini {
    private readonly adlar: AdDizisi[] = [];
    private readonly kelimedenAda = new Map<string, number[]>();
    private readonly bitisiktenAda = new Map<string, number[]>();
    private readonly kimliktenKayda = new Map<string, number[]>();
    private readonly tckn: Set<string>[] = [];
    /** Uzunluğa göre ayrılmış liste kelimeleri */
    private readonly sozluk = new Map<number, { ses: string; harfler: number }[]>();
    private readonly benzerler = new Map<string, Map<string, number>>();

    constructor(private readonly kayitlar: ListeKaydi[]) {
        const ekle = <K>(m: Map<K, number[]>, k: K, v: number) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
        kayitlar.forEach((k, i) => {
            for (const no of k.kimlikler) ekle(this.kimliktenKayda, no, i);
            this.tckn.push(new Set(k.kimlikler.filter(tcknGecerli)));
            const gorulen = new Set<string>();
            [{ ad: k.ad }, ...k.digerAdlar].forEach((a: ListeAdi, sira) => {
                const dizi = this.diziyeCevir(a.ad);
                const anahtar = [...dizi.sesler].sort().join(' ');
                if (!dizi.sayi || gorulen.has(anahtar)) return;
                gorulen.add(anahtar);
                const no = this.adlar.push({ ...dizi, zayif: !!a.zayif, ad: a.ad, kayit: i, asil: sira === 0 }) - 1;
                new Set(dizi.sesler).forEach(s => ekle(this.kelimedenAda, s, no));
                ekle(this.bitisiktenAda, dizi.bitisik, no);
            });
        });
        for (const ses of this.kelimedenAda.keys()) {
            const l = this.sozluk.get(ses.length) ?? [];
            l.push({ ses, harfler: ListeDizini.harfler(ses) });
            this.sozluk.set(ses.length, l);
        }
    }

    private diziyeCevir(ad: string) {
        const k = kelimeler(ad);
        const sesler = k.map(sesiYaz);
        return { kelimeler: k, sesler, bitisik: sesler.join(''), sayi: k.length };
    }

    private static harfler(s: string): number {
        let m = 0;
        for (const h of s) m |= 1 << (h >= 'A' ? h.charCodeAt(0) - 65 : 26 + (h.charCodeAt(0) % 5));
        return m;
    }

    /** Kelimeye benzeyen liste kelimeleri. Aynı kelime binlerce müşteride geçtiği için sonuç saklanır. */
    private benzer(ses: string): Map<string, number> {
        let sonuc = this.benzerler.get(ses);
        if (sonuc) return sonuc;
        sonuc = new Map();
        const maske = ListeDizini.harfler(ses);
        const say = (n: number) => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
        for (let u = ses.length - 2; u <= ses.length + 2; u++) {
            // Benzerlik en az 60 olabilir; bundan fazla harfi farklı kelimeler hesaplanmadan geçilir.
            const azamiFark = Math.floor(Math.max(u, ses.length) * 0.4);
            for (const aday of this.sozluk.get(u) ?? []) {
                if (say(maske & ~aday.harfler) > azamiFark || say(aday.harfler & ~maske) > azamiFark) continue;
                const puan = kelimePuani(ses, aday.ses);
                if (puan) sonuc.set(aday.ses, puan);
            }
        }
        if (this.benzerler.size > 200000) this.benzerler.clear();
        this.benzerler.set(ses, sonuc);
        return sonuc;
    }

    private adPuani(kisi: ReturnType<ListeDizini['diziyeCevir']>, aday: AdDizisi): number {
        const [kisa, uzun] = kisi.sayi <= aday.sayi ? [kisi, aday] : [aday, kisi];
        const ciftler: [number, number, number][] = [];
        kisa.sesler.forEach((a, i) => uzun.sesler.forEach((b, j) => {
            const puan = kisa.kelimeler[i] === uzun.kelimeler[j] ? 100 : kisi === kisa ? this.benzer(a).get(b) ?? 0 : this.benzer(b).get(a) ?? 0;
            if (puan) ciftler.push([puan, i, j]);
        }));
        ciftler.sort((x, y) => y[0] - x[0]);
        const i_ = new Set<number>(), j_ = new Set<number>();
        let toplam = 0;
        for (const [puan, i, j] of ciftler) {
            if (i_.has(i) || j_.has(j)) continue;
            i_.add(i); j_.add(j); toplam += puan;
        }
        // Tek kelimenin tutması yetmez; yoksa listedeki "Hasan" bütün Hasanları getirir.
        if (i_.size < 2 && uzun.sayi > 1) return 0;
        return toplam / (kisa.sayi + (uzun.sayi - kisa.sayi) * FAZLA_KELIME);
    }

    ara(kisi: AranacakKisi, enAz: number, secenek: { tekKelime?: boolean } = {}): Aday[] {
        const sonuc = new Map<number, Aday>();
        const kimlikler = (kisi.kimlikler ?? []).map(kimligiSadelestir).filter(k => k.length >= 5);
        for (const no of kimlikler) for (const i of this.kimliktenKayda.get(no) ?? []) sonuc.set(i, { id: this.kayitlar[i].id, skor: 100, tur: 'KIMLIK', eslesenAd: this.kayitlar[i].ad });

        const dizi = this.diziyeCevir(kisi.ad);
        const tckn = kimlikler.find(tcknGecerli);
        // Adın her kelimesi için benzer liste kelimeleri; en az iki kelimesi tutan adlar hesaplanır.
        const tutan = new Map<number, number>();
        for (const ses of new Set(dizi.sesler)) {
            const bu = new Set<number>();
            for (const benzer of this.benzer(ses).keys()) for (const a of this.kelimedenAda.get(benzer) ?? []) bu.add(a);
            for (const a of bu) tutan.set(a, (tutan.get(a) ?? 0) + 1);
        }
        const bitisik = new Set(dizi.bitisik.length >= 8 ? this.bitisiktenAda.get(dizi.bitisik) ?? [] : []);
        for (const a of new Set([...tutan.keys(), ...bitisik])) {
            const aday = this.adlar[a];
            const kayit = this.kayitlar[aday.kayit];
            if (kayit.tur === 'DIGER' && kisi.tuzel === false) continue;
            const eski = sonuc.get(aday.kayit);
            if (eski?.tur === 'KIMLIK') continue;
            const tek = Math.min(dizi.sayi, aday.sayi) === 1;
            if (!bitisik.has(a) && (tutan.get(a) ?? 0) < 2 && !tek) continue;
            let puan = Math.max(bitisik.has(a) ? 96 : 0, this.adPuani(dizi, aday));
            if (!puan && secenek.tekKelime && dizi.sayi === 1) puan = 80;
            const tam = puan === 100 && dizi.sayi === aday.sayi;
            const sesiAyni = !tam && dizi.sayi === aday.sayi && puan >= 96;
            // Listeyi yayımlayanın zayıf saydığı takma ad ancak bütünüyle aynıysa ve en az iki kelimeyse dikkate alınır.
            if (aday.zayif && !secenek.tekKelime && (tek || !(tam || sesiAyni))) continue;
            // Kimlik numarasını liste de veriyorsa ve numara farklıysa kişi başkasıdır.
            if (tckn && this.tckn[aday.kayit].size && !this.tckn[aday.kayit].has(tckn)) continue;

            const tur: EslesmeTuru = !aday.asil ? 'TAKMA_AD' : tam ? 'TAM' : sesiAyni ? 'FONETIK' : 'BULANIK';
            let skor = Math.round(tam ? (aday.asil ? 97 : 95) : sesiAyni ? 93 : Math.min(puan, 92));
            if (aday.zayif) skor = Math.min(skor, 88);
            const dogum = dogumUyumu(kisi.dogumTarihi, kayit.dogumTarihleri);
            if (dogum === 1) skor = Math.min(99, skor + 7);
            // Adı aynı olanın doğum tarihi tutmasa da kayıt silinmez, incelemeye gider.
            if (dogum === -1) skor = tam || sesiAyni ? Math.min(skor, 88) : skor - 15;
            if (skor < enAz || (eski && eski.skor >= skor)) continue;
            sonuc.set(aday.kayit, { id: kayit.id, skor, tur, eslesenAd: aday.ad });
        }
        return [...sonuc.values()].sort((a, b) => b.skor - a.skor);
    }
}
