/** Bütün modüllerin kullandığı sunucu adresi. İstekler arayüzün kendi adresine gider, arka uca oradan iletilir (next.config.js). */
export const API_BASE_URL = '/api/v1';

/** Kayıtlardaki dosya yolunu sayfada kullanılacak adrese çevirir. */
export function resolveAssetUrl(url?: string | null): string | null {
    if (!url) return null;
    return /^(https?:|data:|\/)/.test(url) ? url : `/${url}`;
}
