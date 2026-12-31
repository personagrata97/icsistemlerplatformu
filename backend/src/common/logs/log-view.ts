import { ALAN_DEGERLERI } from './log-degerler';
import { ALAN_ADLARI, DEGER_ADLARI, ESKI_ALAN_ADLARI, TEKNIK_KAYIT_ALANLARI } from './log-fields';

/** Ekranda gösterilecek tek değişiklik satırı. Eklenen ve silinen kayıtlarda `once` bulunmaz. */
export interface DegisiklikSatiri { alan: string; once?: string; sonra: string }

const KIMLIK_ALANI = /(Id|Ids|_id)$/;
const KIMLIK = /^(c[a-z0-9]{20,}|[0-9a-f]{8}-[0-9a-f-]{27,})$/;
const cift = (v: any) => v && typeof v === 'object' && !Array.isArray(v) && ('old' in v || 'new' in v);
const coz = (metin: any) => {
    if (typeof metin !== 'string' || !/^\s*[[{]/.test(metin)) return metin;
    try { return JSON.parse(metin); } catch { return metin; }
};

const gun = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' });
const saat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });

function ogeAdi(o: any, adlar: Map<string, string>): string {
    if (o === null || typeof o !== 'object') return adlar.get(String(o)) || String(o);
    const ad = o.name ?? o.displayName ?? o.title ?? o.baslik ?? o.ad ?? o.code ?? o.fileName;
    if (ad) return String(ad);
    return Object.entries(o).filter(([k, v]) => ALAN_ADLARI[k] && v !== null && typeof v !== 'object' && !KIMLIK.test(String(v)))
        .map(([k, v]) => `${ALAN_ADLARI[k]}: ${v}`).join(', ') || 'Ayrıntı';
}

function yaz(ham: any, adlar: Map<string, string>, degerler: Record<string, string> = {}): string {
    const v = coz(ham);
    if (v === null || v === undefined || v === '') return '-';
    if (v === '***') return 'Gizli';
    if (typeof v === 'boolean') return v ? 'Evet' : 'Hayır';
    if (Array.isArray(v)) return v.length ? v.map(o => ogeAdi(o, adlar)).join(', ') : '-';
    if (typeof v === 'object') return ogeAdi(v, adlar);
    const metin = String(v);
    if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2}))?$/.test(metin)) {
        const tarih = new Date(metin);
        if (!isNaN(tarih.getTime())) {
            const geceYarisi = /T(00:00:00|21:00:00)(\.0+)?Z$/.test(metin) || metin.length === 10;
            return geceYarisi ? gun.format(tarih) : `${gun.format(tarih)} ${saat.format(tarih)}`;
        }
    }
    // Uzun olduğu için kısaltılmış listeler ayrıştırılamaz; içindeki adlar gösterilir.
    if (/^\["?\{?"/.test(metin)) {
        const desen = metin.startsWith('["') ? /"([^"]+)"/g : /"(?:name|displayName|title)":"([^"]+)"/g;
        return `${[...metin.matchAll(desen)].map(m => m[1]).join(', ') || 'Uzun liste'}…`;
    }
    return degerler[metin] || adlar.get(metin) || DEGER_ADLARI[metin] || metin;
}

/** Kayıtlardaki kişi, birim ve rol kimlikleri; ekranda adlarıyla gösterilmeleri için toplanır. */
export function kimlikleriTopla(kayitlar: { changeData?: string | null }[]): string[] {
    const kimlikler = new Set<string>();
    const ekle = (v: any) => {
        const d = coz(v);
        if (Array.isArray(d)) d.forEach(ekle);
        else if (typeof d === 'string' && d && d.length <= 60) kimlikler.add(d);
    };
    for (const k of kayitlar) {
        const veri = coz(k.changeData);
        if (!veri || typeof veri !== 'object') continue;
        for (const [alan, v] of Object.entries<any>(veri)) {
            if (!KIMLIK_ALANI.test(alan)) continue;
            if (cift(v)) { ekle(v.old); ekle(v.new); } else ekle(v);
        }
    }
    return [...kimlikler];
}

export function degisiklikSatirlari(changeData: any, adlar: Map<string, string> = new Map()): DegisiklikSatiri[] {
    const veri = coz(changeData);
    if (!veri || typeof veri !== 'object' || Array.isArray(veri)) return [];
    const satirlar: DegisiklikSatiri[] = [];
    for (const [ad, v] of Object.entries<any>(veri)) {
        if (ad === 'id' || TEKNIK_KAYIT_ALANLARI.has(ad)) continue;
        const alan = ALAN_ADLARI[ad] || ESKI_ALAN_ADLARI[ad] || ad;
        const satir = cift(v) ? { alan, once: yaz(v.old, adlar, ALAN_DEGERLERI[ad]), sonra: yaz(v.new, adlar, ALAN_DEGERLERI[ad]) } : { alan, sonra: yaz(v, adlar, ALAN_DEGERLERI[ad]) };
        // Adı bulunamayan kimlikler okuyana bir şey söylemez.
        if ([satir.once, satir.sonra].every(s => !s || s === '-' || KIMLIK.test(s))) continue;
        if (satir.once && KIMLIK.test(satir.once)) satir.once = 'Silinmiş kayıt';
        if (KIMLIK.test(satir.sonra)) satir.sonra = 'Silinmiş kayıt';
        if (satir.once === satir.sonra && satir.sonra !== 'Gizli') continue;
        // Kişi hem kimliğiyle hem adıyla tutulan kayıtlarda aynı satır iki kez yazılmaz.
        if (satirlar.some(s => s.alan === satir.alan && s.once === satir.once && s.sonra === satir.sonra)) continue;
        satirlar.push(satir);
    }
    return satirlar;
}
