import { icerigiGizli } from './log-catalog';

/** Değişikliği anlamlı saymayan alanlar: yalnızca bunlar değiştiyse işlem kaydı yazılmaz. */
const TEKNIK_ALANLAR = new Set([
    'id', 'createdAt', 'updatedAt', 'created_at', 'updated_at', 'lastLoginAt', 'failedLoginAttempts', 'lockedUntil', 'lastEditedAt', 'sonOlcumTarihi',
]);
const GIZLI_ALANLAR = new Set([
    'token', 'refreshtoken', 'accesstoken', 'fasttracktoken', 'apikey', 'pin', 'tcno', 'vkn', 'tc_kimlik', 'kimlikno', 'pasaportno',
    'vergino', 'phone', 'phonenumber', 'telefon', 'telefonno', 'birthday', 'salary',
]);
const GIZLI_PARCALAR = ['password', 'secret', 'tckn', 'vkntckn', 'iban'];
const BUYUK_ALANLAR = new Set(['selectedItems', 'secimParametreleri', 'content', 'buffer', 'fileBuffer', 'embedding', 'rawPayload', 'configJson']);
const AZAMI_DEGER = 2_000;
const AZAMI_KAYIT = 12_000;

function deger(alan: string, v: any): any {
    if (v === null || v === undefined) return null;
    const ad = alan.toLowerCase();
    if (GIZLI_ALANLAR.has(ad) || GIZLI_PARCALAR.some(p => ad.includes(p))) return '***';
    if (BUYUK_ALANLAR.has(alan)) return '[içerik yazılmadı]';
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    const metin = v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : JSON.stringify(v);
    // Metin alanlarında JSON olarak saklanan gizli değerler de yazılmaz.
    const temiz = metin.replace(/("(?:[^"]*(?:tckn|iban|password|secret)[^"]*)"\s*:\s*)"[^"]*"/gi, '$1"***"');
    return temiz.length > AZAMI_DEGER ? `${temiz.slice(0, AZAMI_DEGER)}…` : temiz;
}

const ayni = (a: any, b: any) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const iliskiMi = (v: any) => v && typeof v === 'object' && !(v instanceof Date) && typeof v.toFixed !== 'function';

/** Kaydın alanları; ekleme ve silmede yazılır. */
export function kayitIcerigi(model: string, kayit: any): Record<string, any> {
    const sonuc: Record<string, any> = {};
    for (const [alan, v] of Object.entries(kayit || {})) {
        if (TEKNIK_ALANLAR.has(alan) || v === null || v === undefined || v === '' || iliskiMi(v)) continue;
        sonuc[alan] = icerigiGizli(model) ? '***' : deger(alan, v);
    }
    return sonuc;
}

/** Güncellemede yalnızca değişen alanların önceki ve yeni değeri. */
export function degisenAlanlar(model: string, once: any, sonra: any, gonderilen: any = {}): Record<string, { old: any; new: any }> {
    const sonuc: Record<string, { old: any; new: any }> = {};
    for (const [alan, eski] of Object.entries(once || {})) {
        if (TEKNIK_ALANLAR.has(alan)) continue;
        const yeni = sonra && alan in sonra ? sonra[alan] : alan in (gonderilen || {}) ? gonderilen[alan] : eski;
        if (iliskiMi(yeni) || ayni(eski, yeni)) continue;
        sonuc[alan] = icerigiGizli(model) ? { old: '***', new: '***' } : { old: deger(alan, eski), new: deger(alan, yeni) };
    }
    return sonuc;
}

/** Çağıran kodun verdiği değişiklik verisi de aynı gizleme kurallarından geçer. */
export function verilenDegisiklik(model: string, ham: any): Record<string, any> | null {
    let veri = ham;
    if (typeof ham === 'string') {
        try { veri = JSON.parse(ham); } catch { return { details: deger('details', ham) }; }
    }
    if (!veri || typeof veri !== 'object') return null;
    if (Array.isArray(veri)) veri = { details: veri };
    const sonuc: Record<string, any> = {};
    for (const [alan, v] of Object.entries<any>(veri)) {
        if (TEKNIK_ALANLAR.has(alan) || v === undefined) continue;
        if (v && typeof v === 'object' && !Array.isArray(v) && ('old' in v || 'new' in v)) {
            sonuc[alan] = icerigiGizli(model) ? { old: '***', new: '***' } : { old: deger(alan, v.old), new: deger(alan, v.new) };
        } else if (v !== null && v !== '' && !(iliskiMi(v) && !Array.isArray(v))) {
            sonuc[alan] = icerigiGizli(model) ? '***' : deger(alan, v);
        }
    }
    return sonuc;
}

export function degisiklikMetni(degisiklik: Record<string, any>): string | null {
    const alanlar = Object.entries(degisiklik);
    if (!alanlar.length) return null;
    const sigan: Record<string, any> = {};
    let boy = 0;
    for (const [alan, v] of alanlar) {
        boy += alan.length + JSON.stringify(v).length;
        if (boy > AZAMI_KAYIT) {
            sigan._diger = `${alanlar.length - Object.keys(sigan).length} alan daha`;
            break;
        }
        sigan[alan] = v;
    }
    return JSON.stringify(sigan);
}

/** Kaydı ekranda tanıtan kısa ad: kodu, başlığı ya da adı. */
export function kayitAdi(model: string, kayit: any): string {
    if (!kayit || icerigiGizli(model)) return '';
    const kod = kayit.code ?? kayit.kod ?? kayit.kpi_kodu ?? kayit.senaryo_kodu;
    const ad = kayit.displayName ?? kayit.title ?? kayit.name ?? kayit.baslik ?? kayit.ad ?? kayit.fileName;
    const metin = [kod, ad].filter(v => typeof v === 'string' && v.trim()).join(' - ');
    return metin.length > 120 ? `${metin.slice(0, 120)}…` : metin;
}
