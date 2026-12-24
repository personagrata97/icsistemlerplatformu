/**
 * Pharos İç Sistemler Platformu — Merkezi Hata Çözümleyici ve Kullanıcı Mesajı Standardı
 *
 * Amaç: Tüm API istemcileri ve UI `catch` bloklarının kullanıcıya "İşlem başarısız"
 * gibi nedensiz mesajlar yerine sorunun gerçek nedenini ve çözüm yolunu net Türkçe ile
 * aktarmasını sağlamak.
 */

export class ApiError extends Error {
    status?: number;
    code?: string;

    constructor(message: string, status?: number, code?: string) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
    }
}

const GENERIC_RAW_MESSAGES = new Set([
    'bad request',
    'unauthorized',
    'forbidden',
    'forbidden resource',
    'not found',
    'conflict',
    'payload too large',
    'too many requests',
    'internal server error',
    'bad gateway',
    'service unavailable',
    'gateway timeout',
    'bir hata oluştu',
    'sunucu hatası',
    'api hatası',
    'i̇stek başarısız oldu',
    'istek başarısız oldu',
]);

export function getDefaultMessageForStatus(status?: number, fallback?: string): string {
    switch (status) {
        case 400:
            return fallback || 'Girilen bilgiler eksik veya geçersiz. Alanları kontrol edip tekrar deneyin.';
        case 401:
            return 'Oturum süreniz doldu veya giriş yapmanız gerekiyor. Yeniden giriş yapın.';
        case 403:
            return 'Bu işlem için yetkiniz yok. Yetki için sistem yöneticinize başvurun.';
        case 404:
            return fallback || 'İstenen kayıt veya kaynak bulunamadı. Sayfayı yenileyip tekrar kontrol edin.';
        case 409:
            return 'İşlem mevcut bir kayıt veya durumla çakışıyor. Güncel bilgileri kontrol edin.';
        case 413:
            return 'Yüklemeye çalıştığınız dosya izin verilen boyut sınırını aşıyor. Daha küçük bir dosya seçin.';
        case 422:
            return fallback || 'Gönderilen veriler doğrulanamadı. Zorunlu alanları kontrol edin.';
        case 429:
            return 'Üst üste çok fazla istek gönderdiniz. Güvenlik sınırına ulaşıldı; 1 dakika bekleyip tekrar deneyin.';
        case 500:
        case 502:
        case 503:
        case 504:
            return 'Sunucu tarafında geçici bir sorun oluştu. Biraz sonra tekrar deneyin; sorun sürerse teknik ekibe bildirin.';
        default:
            return fallback || 'İşlem sırasında beklenmeyen bir hata oluştu. Tekrar deneyin.';
    }
}

function normalizeRawMessage(raw: string, status?: number, fallback?: string): string {
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
        return getDefaultMessageForStatus(status, fallback);
    }

    const lower = trimmed.toLowerCase();

    if (
        status === 429 ||
        lower.includes('throttlerexception') ||
        lower.includes('too many requests') ||
        lower.includes('rate limit')
    ) {
        if (trimmed.length > 25 && !lower.includes('throttler') && !lower.includes('too many')) {
            return trimmed;
        }
        return getDefaultMessageForStatus(429, fallback);
    }

    if (lower === 'failed to fetch' || lower.includes('networkerror') || lower.includes('err_connection_refused')) {
        return 'Sunucuya erişilemiyor. Ağ bağlantınızı kontrol edip tekrar deneyin.';
    }

    if (lower.includes('loading chunk') || lower.includes('chunkloaderror') || lower.includes('dynamically imported module')) {
        return 'Uygulama kaynakları güncellendi. Sayfayı yenileyip (F5) tekrar deneyin.';
    }

    if (lower.includes('aborterror') || lower.includes('the user aborted a request')) {
        return 'Sunucu yanıt vermedi (zaman aşımı). Tekrar deneyin.';
    }

    if (GENERIC_RAW_MESSAGES.has(lower) || /^cannot (get|post|put|patch|delete) /i.test(trimmed)) {
        return getDefaultMessageForStatus(status, fallback);
    }

    if (/^failed to /i.test(trimmed) || /^http \d{3}/i.test(trimmed)) {
        return getDefaultMessageForStatus(status, fallback);
    }

    return trimmed;
}

/**
 * Fetch Response nesnesinden açıklayıcı Türkçe ApiError üretir.
 */
export async function parseApiError(res: Response, fallback?: string): Promise<ApiError> {
    let rawMessage = '';
    let kod: string | undefined;
    try {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            const data = await res.json();
            if (typeof data?.code === 'string') kod = data.code;
            if (Array.isArray(data?.message)) {
                rawMessage = data.message.filter(Boolean).join(', ');
            } else if (typeof data?.message === 'string') {
                rawMessage = data.message;
            } else if (typeof data?.error === 'string') {
                rawMessage = data.error;
            }
        } else {
            const text = await res.text();
            if (text && text.length < 300 && !text.trim().startsWith('<')) {
                rawMessage = text.trim();
            }
        }
    } catch {
        // JSON / text okunamazsa durum koduna göre varsayılan mesaja düş
    }

    const message = normalizeRawMessage(rawMessage, res.status, fallback);
    return new ApiError(message, res.status, kod);
}

/**
 * Herhangi bir `catch (error)` bloğunda kullanıcıya gösterilecek net Türkçe toast mesajını döndürür.
 * Backend iş kuralı veya HTTP durum mesajı varsa onu korur; yoksa bağlamsal `fallback` mesajını kullanır.
 */
export function getUserErrorMessage(error: unknown, fallback: string = 'İşlem sırasında bir hata oluştu.'): string {
    if (!error) return fallback;

    if (error instanceof ApiError) {
        return normalizeRawMessage(error.message, error.status, fallback);
    }

    if (error instanceof Error) {
        const anyErr = error as any;
        const status = typeof anyErr?.status === 'number'
            ? anyErr.status
            : typeof anyErr?.statusCode === 'number'
                ? anyErr.statusCode
                : undefined;

        if (error.name === 'AbortError') {
            return 'Sunucu yanıt vermedi (zaman aşımı). Tekrar deneyin.';
        }

        const normalized = normalizeRawMessage(error.message, status, fallback);
        return normalized || fallback;
    }

    if (typeof error === 'string' && error.trim()) {
        return normalizeRawMessage(error, undefined, fallback);
    }

    const anyObj = error as any;
    if (typeof anyObj?.message === 'string' && anyObj.message.trim()) {
        return normalizeRawMessage(anyObj.message, anyObj?.status || anyObj?.statusCode, fallback);
    }

    return fallback;
}
