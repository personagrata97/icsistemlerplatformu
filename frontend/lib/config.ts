/**
 * Kurumsal İç Sistemler Platformu — Merkezi Ortam ve API Yapılandırması
 * Tüm modüller (İç Denetim, İç Kontrol, Risk Yönetimi, Yaptırım ve Uyum)
 * API adresini tek bir merkezi noktadan alır.
 */

const rawEnvUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1').trim().replace(/\/+$/, '');

/**
 * Sunucu kök adresi (Örn: http://localhost:3001)
 */
export const API_ORIGIN: string = rawEnvUrl.replace(/\/api\/v1$/, '');

/**
 * Versiyonlu REST API taban adresi (Örn: http://localhost:3001/api/v1)
 */
export const API_BASE_URL: string = `${API_ORIGIN}/api/v1`;

/**
 * Sunucu üzerindeki statik dosya / fotoğraf yollarını tam adrese dönüştürür.
 */
export function resolveAssetUrl(url?: string | null): string | null {
    if (!url) return null;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
        return url;
    }
    return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}
