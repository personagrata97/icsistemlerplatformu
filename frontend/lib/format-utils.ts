import { resolveAssetUrl } from './config';

const BICIM = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Tarihi parçalarına ayırır. Bilgisayarın saat dilimi ne olursa olsun Türkiye saati kullanılır; "24.12.2026 14:30" yazımı da okunur. */
function parcalar(deger: unknown): Record<string, string> | null {
    if (deger === null || deger === undefined || deger === '') return null;
    const yazim = typeof deger === 'string' ? deger.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[\s-]+(\d{1,2}):(\d{2}))?/) : null;
    const an = yazim
        ? new Date(`${yazim[3]}-${yazim[2].padStart(2, '0')}-${yazim[1].padStart(2, '0')}T${(yazim[4] ?? '00').padStart(2, '0')}:${yazim[5] ?? '00'}:00+03:00`)
        : new Date(deger as string | number | Date);
    return isNaN(an.getTime()) ? null : Object.fromEntries(BICIM.formatToParts(an).map(p => [p.type, p.value]));
}

/** Tarih: gg.aa.yyyy */
export const formatDate = (tarih?: string | number | Date | null): string => {
    const p = parcalar(tarih);
    return p ? `${p.day}.${p.month}.${p.year}` : '-';
};

/** İki tarih arası: "01.03.2027 - 19.03.2027". Aynı günse tek tarih yazılır. */
export const donemYaz = (bas?: string | number | Date | null, son?: string | number | Date | null): string =>
    [...new Set([formatDate(bas), formatDate(son)].filter(t => t !== '-'))].join(' - ') || '-';

/** Tarih ve saat: gg.aa.yyyy ss:dd */
export const formatDateTime = (tarih?: string | number | Date | null): string => {
    const p = parcalar(tarih);
    return p ? `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}` : '-';
};

/** Sistemde yapılan bir işlemin kişisi ve anı: "Mert Yıldız, 24.12.2026 14:32". Hazırlama, onay, iade, imza ve yükleme bilgilerinin tek yazımıdır. */
export const kimNeZaman = (ad?: string | null, tarih?: string | Date | null): string => [ad, tarih && formatDateTime(tarih)].filter(Boolean).join(', ') || '-';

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
    if (b < 1024) return `${b} bayt`;
    if (b < 1024 * 1024) return `${Math.ceil(b / 1024)} KB`;
    return `${(b / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}

export const paraBirimiAdi = (kod: string) => (kod === 'TRY' ? 'TL' : kod);

/** Kartta ve cümlede geçen tutar: "24.000 TL", kuruş varsa "18.500,50 TL". Tablo ve ayrıntıda kuruşu her zaman yazan MoneyText kullanılır. */
export const formatMoney = (tutar: number, paraBirimi = 'TRY') =>
    `${tutar.toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(tutar) ? 0 : 2, maximumFractionDigits: 2 })} ${paraBirimiAdi(paraBirimi)}`;
