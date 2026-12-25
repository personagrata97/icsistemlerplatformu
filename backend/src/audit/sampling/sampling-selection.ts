import { BadRequestException } from '@nestjs/common';
import { sayiCoz, TabloSatiri, tarihCoz } from '../../common/spreadsheet.util';
import type { OrneklemeYontemi } from './yontemler';
import { karistir, Rng } from './sampling-math';

export interface SecimKurali {
    type: 'filter' | 'sort';
    column: string;
    operator?: string;
    value?: string | null;
    /** Listeden seçilen değerler ("=" ve "!=") */
    degerler?: string[] | null;
    enAz?: string | null;
    enCok?: string | null;
    direction?: 'asc' | 'desc';
}

export interface SecimSonucu<T> {
    secilen: T[];
    aciklama: string;
    /** Parasal birim: doğrudan alınan kayıtlar listenin başındadır, kalanlar bu aralıkla seçilir. */
    kesin?: number;
    aralik?: number;
}

const adet = (n: number) => n.toLocaleString('tr-TR');

function karsilastir(a: unknown, b: unknown): number {
    const [sa, sb] = [sayiCoz(a), sayiCoz(b)];
    if (sa !== null && sb !== null) return sa - sb;
    const [ta, tb] = [tarihCoz(a), tarihCoz(b)];
    if (ta && tb) return ta.getTime() - tb.getTime();
    return String(a ?? '').localeCompare(String(b ?? ''), 'tr-TR');
}

/** Büyüklük karşılaştırması; iki değer de sayı ya da tarih değilse null. */
function farkAl(a: unknown, b: unknown): number | null {
    const [sa, sb] = [sayiCoz(a), sayiCoz(b)];
    if (sa !== null && sb !== null) return sa - sb;
    const [ta, tb] = [tarihCoz(a), tarihCoz(b)];
    return ta && tb ? ta.getTime() - tb.getTime() : null;
}

function filtreUygun(satir: TabloSatiri, kural: SecimKurali): boolean {
    const deger = satir[kural.column];
    if (deger === undefined || deger === null || deger === '') return false;
    const metin = String(deger);

    if (kural.degerler?.length) {
        const secili = kural.degerler.includes(metin);
        return kural.operator === '!=' ? !secili : secili;
    }
    const aranan = String(kural.value ?? '').trim();
    switch (kural.operator) {
        case '>': { const f = farkAl(deger, aranan); return f !== null && f > 0; }
        case '<': { const f = farkAl(deger, aranan); return f !== null && f < 0; }
        case '=': return metin === aranan || farkAl(deger, aranan) === 0;
        case '!=': return metin !== aranan && farkAl(deger, aranan) !== 0;
        case 'contains': return metin.toLocaleLowerCase('tr-TR').includes(aranan.toLocaleLowerCase('tr-TR'));
        case 'between': {
            const { enAz, enCok } = kural;
            if (enAz) { const f = farkAl(deger, enAz); if (f === null || f < 0) return false; }
            if (enCok) { const f = farkAl(deger, enCok); if (f === null || f > 0) return false; }
            return true;
        }
        default:
            throw new BadRequestException(`Geçersiz filtre işlemi: "${kural.operator}".`);
    }
}

/** Filtreleri uygular, ardından ilk sıralama kuralına göre dizer. */
export function kurallariUygula(satirlar: TabloSatiri[], kurallar: SecimKurali[]): TabloSatiri[] {
    const kolonlar = new Set(satirlar.length > 0 ? Object.keys(satirlar[0]) : []);
    for (const k of kurallar) {
        if (!kolonlar.has(k.column)) {
            throw new BadRequestException(`"${k.column}" sütunu kayıtlarda yok. Filtreyi düzeltin ya da kaldırın.`);
        }
    }
    const filtreler = kurallar.filter(k => k.type === 'filter');
    const sonuc = satirlar.filter(s => filtreler.every(k => filtreUygun(s, k)));
    const siralama = kurallar.find(k => k.type === 'sort');
    if (siralama) {
        const yon = siralama.direction === 'asc' ? 1 : -1;
        sonuc.sort((a, b) => yon * karsilastir(a[siralama.column], b[siralama.column]));
    }
    return sonuc;
}

export function rastgeleSec<T>(evren: T[], n: number, rng: Rng): SecimSonucu<T> {
    return {
        secilen: karistir(evren, rng).slice(0, n),
        aciklama: `${adet(evren.length)} kayıttan ${adet(n)} kayıt kurayla seçildi; her kaydın seçilme şansı eşitti.`,
    };
}

export function sistematikSec<T>(evren: T[], n: number, rng: Rng): SecimSonucu<T> {
    const aralik = evren.length / n;
    const baslangic = rng() * aralik;
    const secilen = Array.from({ length: n }, (_, i) => evren[Math.min(evren.length - 1, Math.floor(baslangic + i * aralik))]);
    return {
        secilen,
        aciklama: `Kurayla belirlenen ${adet(Math.floor(baslangic) + 1)}. kayıttan başlandı, her ${aralik.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} kayıtta bir seçilerek ${adet(n)} kayda ulaşıldı.`,
    };
}

function grupla(evren: TabloSatiri[], kolon: string | undefined, yontem: string): Map<string, TabloSatiri[]> {
    if (!kolon) throw new BadRequestException(`${yontem} seçim için gruplama sütununu seçin.`);
    if (!(kolon in evren[0])) throw new BadRequestException(`"${kolon}" sütunu kayıtlarda yok.`);
    const gruplar = new Map<string, TabloSatiri[]>();
    for (const satir of evren) {
        const anahtar = String(satir[kolon] ?? '').trim() || 'Belirtilmemiş';
        const grup = gruplar.get(anahtar);
        if (grup) grup.push(satir); else gruplar.set(anahtar, [satir]);
    }
    return gruplar;
}

/** Orantılı dağıtım (en büyük kalan yöntemi): paylar evrendeki ağırlıkla orantılıdır, toplamı n'dir. */
export function tabakaliSec(evren: TabloSatiri[], n: number, kolon: string | undefined, rng: Rng): SecimSonucu<TabloSatiri> {
    const gruplar = [...grupla(evren, kolon, 'Tabakalı').entries()];
    const paylar = gruplar.map(([ad, satirlar]) => {
        const tam = (n * satirlar.length) / evren.length;
        return { ad, satirlar, pay: Math.floor(tam), kalan: tam - Math.floor(tam) };
    });
    let eksik = n - paylar.reduce((t, p) => t + p.pay, 0);
    for (const p of [...paylar].sort((a, b) => b.kalan - a.kalan)) {
        if (eksik === 0) break;
        if (p.pay < p.satirlar.length) { p.pay++; eksik--; }
    }
    const temsilsiz = paylar.filter(p => p.pay === 0).length;
    return {
        secilen: paylar.flatMap(p => karistir(p.satirlar, rng).slice(0, p.pay)),
        aciklama: `Kayıtlar "${kolon}" sütununa göre ${paylar.length} gruba ayrıldı, ${adet(n)} kayıt grupların payına göre dağıtılıp kurayla seçildi.`
            + (temsilsiz > 0 ? ` ${temsilsiz} grup küçük olduğu için örnekleme girmedi; onlardan da kayıt istiyorsanız örneklemi büyütün.` : ''),
    };
}

/** Küme seçiminde sonuç, seçilen kümelerin tüm kayıtlarıdır; kayıt sayısı n'den farklı olabilir. */
export function kumeSec(evren: TabloSatiri[], n: number, kolon: string | undefined, rng: Rng): SecimSonucu<TabloSatiri> {
    const gruplar = grupla(evren, kolon, 'Küme');
    const kumeSayisi = Math.min(gruplar.size, Math.max(1, Math.round((n * gruplar.size) / evren.length)));
    const adlar = karistir([...gruplar.keys()], rng).slice(0, kumeSayisi);
    const secilen = adlar.flatMap(a => gruplar.get(a) as TabloSatiri[]);
    return {
        secilen,
        aciklama: `"${kolon}" sütunundaki ${gruplar.size} gruptan ${kumeSayisi} grup kurayla seçildi (${adlar.slice(0, 20).join(', ')}${adlar.length > 20 ? ' ve diğerleri' : ''}), bu grupların ${adet(secilen.length)} kaydının tamamı alındı.`,
    };
}

/**
 * Parasal birim örneklemesi: tutarla orantılı sistematik seçim.
 * Seçim aralığına eşit ya da ondan büyük kayıtlar kesin seçilir, kalanlar sabit aralıkla taranır.
 */
export function parasalBirimSec(evren: TabloSatiri[], n: number, kolon: string | undefined, rng: Rng): SecimSonucu<TabloSatiri> {
    if (!kolon) throw new BadRequestException('Parasal birim örneklemesi için tutar sütununu seçin.');
    if (!(kolon in evren[0])) throw new BadRequestException(`"${kolon}" sütunu kayıtlarda yok.`);

    const tumu = evren.map(satir => ({ satir, tutar: sayiCoz(satir[kolon]) }));
    const okunamayan = tumu.filter(k => k.tutar === null).length;
    if (okunamayan === tumu.length) throw new BadRequestException(`"${kolon}" sütununda tutar bulunamadı.`);
    let kalan = tumu.filter(k => k.tutar !== null && k.tutar > 0) as { satir: TabloSatiri; tutar: number }[];
    const disarida = tumu.length - kalan.length;
    if (kalan.length === 0) throw new BadRequestException(`"${kolon}" sütununda sıfırdan büyük tutar bulunamadı.`);

    const kesin: TabloSatiri[] = [];
    let hedef = Math.min(n, kalan.length);
    let aralik = 0;
    while (hedef > 0 && kalan.length > 0) {
        aralik = kalan.reduce((t, k) => t + k.tutar, 0) / hedef;
        const buyukler = kalan.filter(k => k.tutar >= aralik);
        if (buyukler.length === 0) break;
        kesin.push(...buyukler.map(k => k.satir));
        kalan = kalan.filter(k => k.tutar < aralik);
        hedef -= buyukler.length;
    }

    const secilen: TabloSatiri[] = [];
    if (hedef > 0 && kalan.length > 0) {
        const nokta = rng() * aralik;
        let birikim = 0;
        for (const k of kalan) {
            birikim += k.tutar;
            // Her kaydın tutarı aralıktan küçük olduğu için bir kayıt en fazla bir kez seçilir.
            if (secilen.length < hedef && birikim > nokta + secilen.length * aralik) secilen.push(k.satir);
        }
    }
    return {
        secilen: [...kesin, ...secilen], kesin: kesin.length, aralik,
        aciklama: `Kayıtlar "${kolon}" sütunundaki tutara göre seçildi. En yüksek tutarlı ${adet(kesin.length)} kayıt doğrudan, ${adet(secilen.length)} kayıt her ${adet(Math.round(aralik))} TL'de bir alındı.`
            + (disarida > 0 ? ` Tutarı sıfır, eksi ya da okunamayan ${adet(disarida)} kayıt seçime girmedi; bunları ayrıca inceleyin.` : ''),
    };
}

/** Yargısal seçim: müfettişin kurallarıyla süzülüp sıralanan listenin başındaki kayıtlar. */
export function yargisalSec<T>(evren: T[], n: number, siralamaVar: boolean): SecimSonucu<T> {
    if (n < evren.length && !siralamaVar) {
        throw new BadRequestException(
            `Filtreye uyan ${adet(evren.length)} kayıttan ${adet(n)} tanesi seçilecek. Hangilerinin öne alınacağını belirlemek için bir sıralama ekleyin.`,
        );
    }
    return {
        secilen: evren.slice(0, n),
        aciklama: n < evren.length
            ? `Müfettişin belirlediği filtre ve sıralamaya göre baştaki ${adet(n)} kayıt alındı.`
            : `Müfettişin belirlediği filtreye uyan ${adet(n)} kaydın tamamı alındı.`,
    };
}

export function ornekleSec(
    yontem: OrneklemeYontemi,
    evren: TabloSatiri[],
    n: number,
    secenekler: { grupKolonu?: string; tutarKolonu?: string; siralamaVar?: boolean },
    rng: Rng,
): SecimSonucu<TabloSatiri> {
    switch (yontem) {
        case 'Rastgele': return rastgeleSec(evren, n, rng);
        case 'Sistematik': return sistematikSec(evren, n, rng);
        case 'Tabakalı': return tabakaliSec(evren, n, secenekler.grupKolonu, rng);
        case 'Küme': return kumeSec(evren, n, secenekler.grupKolonu, rng);
        case 'Parasal Birim': return parasalBirimSec(evren, n, secenekler.tutarKolonu, rng);
        case 'Yargısal': return yargisalSec(evren, n, Boolean(secenekler.siralamaVar));
    }
}
