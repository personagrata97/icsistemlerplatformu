import { resolveAssetUrl } from './config';

/**
 * Kurumsal tarih formatlayıcı — dd.MM.yyyy (Örn: 23.09.2026)
 */
export const formatDate = (dateString?: string | Date | null): string => {
    if (!dateString) return '-';
    try {
        const date = dateString instanceof Date ? dateString : new Date(dateString);

        if (isNaN(date.getTime())) {
            if (typeof dateString === 'string' && dateString.includes('.')) {
                const parts = dateString.split(/[.\s-]/);
                if (parts.length >= 3) {
                    const day = parts[0].padStart(2, '0');
                    const month = parts[1].padStart(2, '0');
                    const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                    const testDate = new Date(`${year}-${month}-${day}`);
                    if (!isNaN(testDate.getTime())) return `${day}.${month}.${year}`;
                }
            }
            return '-';
        }

        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}.${month}.${year}`;
    } catch {
        return '-';
    }
};

/**
 * Kurumsal tarih-saat formatlayıcı — dd.MM.yyyy - HH:mm (Örn: 23.09.2026 - 14:30)
 */
export const formatDateTime = (dateString?: any): string => {
    if (dateString === null || dateString === undefined || dateString === '') return '-';

    try {
        let date =
            dateString instanceof Date ||
            Object.prototype.toString.call(dateString) === '[object Date]' ||
            (dateString && typeof dateString.getTime === 'function')
                ? dateString
                : new Date(dateString);

        if (isNaN(date.getTime()) && typeof dateString === 'string') {
            const parts = dateString.split(/[.\s-:]+/).filter(Boolean);
            if (parts.length >= 3) {
                const day = parts[0].padStart(2, '0');
                const month = parts[1].padStart(2, '0');
                const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                const hours = parts[3]?.padStart(2, '0') || '00';
                const minutes = parts[4]?.padStart(2, '0') || '00';
                date = new Date(`${year}-${month}-${day}T${hours}:${minutes}:00`);
            }
        }

        if (isNaN(date.getTime())) return '-';

        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');

        return `${day}.${month}.${year} - ${hours}:${minutes}`;
    } catch {
        return '-';
    }
};

/**
 * Telefon numarası formatlayıcı — 05XX XXX XX XX
 */
export const formatPhone = (phone?: string): string => {
    if (!phone) return '-';
    const cleaned = phone.replace(/\D/g, '');

    if (cleaned.length === 11 && cleaned.startsWith('0')) {
        return `${cleaned.substring(0, 4)} ${cleaned.substring(4, 7)} ${cleaned.substring(7, 9)} ${cleaned.substring(9, 11)}`;
    }
    if (cleaned.length === 10) {
        return `0${cleaned.substring(0, 3)} ${cleaned.substring(3, 6)} ${cleaned.substring(6, 8)} ${cleaned.substring(8, 10)}`;
    }

    return phone;
};

/**
 * Kurumsal fotoğraf / dosya URL çözümleyicisi
 */
export const getPhotoUrl = (url?: string): string => {
    return resolveAssetUrl(url) || '';
};

/** Dosya boyutu: 512 B, 84 KB, 2,4 MB */
export function dosyaBoyutu(bayt?: number | string | null): string {
    const b = Number(bayt);
    if (!Number.isFinite(b) || b <= 0) return '-';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.ceil(b / 1024)} KB`;
    return `${(b / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}

/** Tutar, para biriminin simgesiyle: ₺1.234,56 */
export const formatMoney = (tutar: number, paraBirimi = 'TRY') => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: paraBirimi }).format(tutar);
