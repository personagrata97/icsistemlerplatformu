import { BadRequestException } from '@nestjs/common';
import { sayiCoz, TabloSatiri, tarihCoz } from '../../common/spreadsheet.util';
import { karistir, Rng } from './sampling-math';

export const ORNEKLEME_YONTEMLERI = ['Rastgele', 'Sistematik', 'Tabakalı', 'Küme', 'Parasal Birim', 'Yargısal'] as const;
export type OrneklemeYontemi = typeof ORNEKLEME_YONTEMLERI[number];

/** Sapma oranı evrene yalnızca bu yöntemlerle seçilmiş örneklemden genellenebilir. */
export const ISTATISTIKSEL_YONTEMLER: readonly string[] = ['Rastgele', 'Sistematik', 'Tabakalı'];

const YONTEM_ESDEGERLERI: Record<string, OrneklemeYontemi> = { 'Katmanlı': 'Tabakalı', MUS: 'Parasal Birim' };

export function yontemCoz(yontem: unknown): OrneklemeYontemi {
    const ad = String(yontem ?? '').trim();
    const bulunan = YONTEM_ESDEGERLERI[ad] ?? ORNEKLEME_YONTEMLERI.find(y => y === ad);
    if (!bulunan) throw new BadRequestException(`Geçersiz örnekleme yöntemi: "${ad}".`);
    return bulunan;
}

export interface SecimKurali {
    type: 'filter' | 'sort';
    column: string;
    operator?: string;
    value?: string | string[];
    direction?: 'asc' | 'desc';
}

export interface SecimSonucu<T> {
    secilen: T[];
    aciklama: string;
}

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

    if (Array.isArray(kural.value)) {
        if (kural.value.length === 0) return true;
        const secili = kural.value.includes(metin);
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
            const [enAz, enCok] = aranan.split('-').map(p => p.trim());
            if (!enAz && !enCok) return true;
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
            throw new BadRequestException(`"${k.column}" kolonu veri setinde bulunmuyor. Kuralı düzeltin veya kaldırın.`);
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
        aciklama: `${evren.length} kayıt arasından, her kaydın seçilme olasılığı eşit olacak şekilde ${n} kayıt seçildi.`,
    };
}

export function sistematikSec<T>(evren: T[], n: number, rng: Rng): SecimSonucu<T> {
    const aralik = evren.length / n;
    const baslangic = rng() * aralik;
    const secilen = Array.from({ length: n }, (_, i) => evren[Math.min(evren.length - 1, Math.floor(baslangic + i * aralik))]);
    return {
        secilen,
        aciklama: `Rastgele belirlenen ${Math.floor(baslangic) + 1}. kayıttan başlanarak ${aralik.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} aralıkla ${n} kayıt seçildi.`,
    };
}

function grupla(evren: TabloSatiri[], kolon: string | undefined, yontem: string): Map<string, TabloSatiri[]> {
    if (!kolon) throw new BadRequestException(`${yontem} seçim için gruplama kolonu belirtilmelidir.`);
    if (!(kolon in evren[0])) throw new BadRequestException(`"${kolon}" kolonu veri setinde bulunmuyor.`);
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
        aciklama: `Evren "${kolon}" kolonuna göre ${paylar.length} tabakaya ayrıldı, ${n} kayıt tabakaların evrendeki payıyla orantılı dağıtıldı.`
            + (temsilsiz > 0 ? ` ${temsilsiz} tabaka küçük olduğu için örnekleme girmedi; bu tabakaların da temsil edilmesi gerekiyorsa örneklem büyüklüğünü artırın.` : ''),
    };
}

/** Küme seçiminde sonuç, seçilen kümelerin tüm kayıtlarıdır; kayıt sayısı n'den farklı olabilir. */
export function kumeSec(evren: TabloSatiri[], n: number, kolon: string | undefined, rng: Rng): SecimSonucu<TabloSatiri> {
    const gruplar = grupla(evren, kolon, 'Küme');
    const adet = Math.min(gruplar.size, Math.max(1, Math.round((n * gruplar.size) / evren.length)));
    const adlar = karistir([...gruplar.keys()], rng).slice(0, adet);
    const secilen = adlar.flatMap(a => gruplar.get(a) as TabloSatiri[]);
    return {
        secilen,
        aciklama: `"${kolon}" kolonundaki ${gruplar.size} kümeden ${adet} küme rastgele seçildi (${adlar.join(', ')}) ve bu kümelerin ${secilen.length} kaydının tamamı alındı.`,
    };
}

/**
 * Parasal birim örneklemesi: tutarla orantılı sistematik seçim.
 * Seçim aralığına eşit ya da ondan büyük kayıtlar kesin seçilir, kalanlar sabit aralıkla taranır.
 */
export function parasalBirimSec(evren: TabloSatiri[], n: number, kolon: string | undefined, rng: Rng): SecimSonucu<TabloSatiri> {
    if (!kolon) throw new BadRequestException('Parasal birim örneklemesi için tutar kolonu belirtilmelidir.');
    if (!(kolon in evren[0])) throw new BadRequestException(`"${kolon}" kolonu veri setinde bulunmuyor.`);

    const tumu = evren.map(satir => ({ satir, tutar: sayiCoz(satir[kolon]) }));
    const okunamayan = tumu.filter(k => k.tutar === null).length;
    if (okunamayan === tumu.length) throw new BadRequestException(`"${kolon}" kolonunda sayısal tutar bulunamadı.`);
    let kalan = tumu.filter(k => k.tutar !== null && k.tutar > 0) as { satir: TabloSatiri; tutar: number }[];
    const disarida = tumu.length - kalan.length;
    if (kalan.length === 0) throw new BadRequestException(`"${kolon}" kolonunda sıfırdan büyük tutar bulunamadı.`);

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
        secilen: [...kesin, ...secilen],
        aciklama: `Kayıtlar "${kolon}" kolonundaki tutarla orantılı olasılıkla seçildi. Tutarı seçim aralığına ulaşan ${kesin.length} kayıt doğrudan, ${secilen.length} kayıt sabit aralıkla alındı.`
            + (disarida > 0 ? ` Tutarı sıfır, negatif veya okunamayan ${disarida} kayıt bu yöntemin kapsamı dışındadır; ayrıca incelenmelidir.` : ''),
    };
}

/** Yargısal seçim: müfettişin kurallarıyla süzülüp sıralanan listenin başındaki kayıtlar. */
export function yargisalSec<T>(evren: T[], n: number, siralamaVar: boolean): SecimSonucu<T> {
    if (n < evren.length && !siralamaVar) {
        throw new BadRequestException(
            `Kurallara uyan ${evren.length} kayıt var, ${n} kayıt istendi. Yargısal seçimde hangi kayıtların öne alınacağını belirlemek için bir sıralama kuralı ekleyin.`,
        );
    }
    return {
        secilen: evren.slice(0, n),
        aciklama: n < evren.length
            ? `Müfettişin belirlediği filtre ve sıralamaya göre ilk ${n} kayıt seçildi.`
            : `Müfettişin belirlediği kurallara uyan ${n} kaydın tamamı seçildi.`,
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
