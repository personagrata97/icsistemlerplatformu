/**
 * Sunucuya giden bütün isteklerin tek yolu. Oturum çerezini tarayıcı ekler; sayfa oturum anahtarını görmez.
 */
export interface IstekAyari extends Omit<RequestInit, 'signal'> {
    /** Yanıt için beklenecek süre (ms). Dosya yüklemede varsayılan 2 dakika, diğer isteklerde 1 dakikadır. */
    timeout?: number;
    /** Ekranın kendiliğinden yaptığı istek (bildirim sayacı gibi); oturumu canlı tutmaz. */
    arkaPlan?: boolean;
    /** Etik bildirim uçları; oturumu olan çalışanın kimliği bildirimle birlikte gitmesin diye çerez eklenmez. */
    kimliksiz?: boolean;
}

/** Oturum çerezi yalnızca platformun kendi sunucusuna gider. */
function adresiDenetle(adres: string) {
    if (new URL(adres, window.location.origin).origin !== window.location.origin) throw new Error('Bu adres platformun dışında olduğu için açılamaz.');
}

/** Tarama ve liste güncelleme gibi uzun süren işlemler */
export const UZUN_ISLEM = 300_000;

let oturumBitince: () => void = () => { };
export const oturumBitinceAyarla = (islem: () => void) => { oturumBitince = islem; };

export async function istek(adres: string, { timeout, arkaPlan, kimliksiz, headers, ...ayar }: IstekAyari = {}): Promise<Response> {
    adresiDenetle(adres);
    const basliklar = new Headers(headers);
    basliklar.set('X-Requested-With', 'pharos');
    if (arkaPlan) basliklar.set('X-Arka-Plan', '1');
    if (typeof ayar.body === 'string' && !basliklar.has('Content-Type')) basliklar.set('Content-Type', 'application/json');

    const iptal = new AbortController();
    const sayac = setTimeout(() => iptal.abort(), timeout ?? (ayar.body instanceof FormData ? 120_000 : 60_000));
    try {
        const yanit = await fetch(adres, { ...ayar, headers: basliklar, credentials: kimliksiz ? 'omit' : 'include', signal: iptal.signal });
        if (yanit.status === 401 && !kimliksiz && !adres.endsWith('/auth/login')) oturumBitince();
        return yanit;
    } catch (hata: any) {
        throw new Error(hata?.name === 'AbortError'
            ? 'Sunucu zamanında yanıt vermedi. Yeniden deneyin.'
            : 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.');
    } finally {
        clearTimeout(sayac);
    }
}

/** Boş olmayan alanlardan sorgu metni üretir. */
export function sorguMetni(alanlar: Record<string, unknown>): string {
    return new URLSearchParams(Object.entries(alanlar).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString();
}
