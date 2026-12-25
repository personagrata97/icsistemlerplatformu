/** Belgede, bildirimde ve işlem kaydında tarihin tek yazımı. Sunucunun saat dilimi ne olursa olsun Türkiye saatine göre yazılır. */
const SAAT_DILIMI = 'Europe/Istanbul';
type Girdi = Date | string | null | undefined;

function yaz(d: Girdi, bicim: Intl.DateTimeFormatOptions): string | null {
    const t = d ? new Date(d) : null;
    return t && !isNaN(t.getTime()) ? t.toLocaleString('tr-TR', { ...bicim, timeZone: SAAT_DILIMI }) : null;
}

/** 25.12.2026: termin, dönem, karar ve belge tarihleri */
export function tarihYaz(d: Date): string;
export function tarihYaz(d: Girdi): string | null;
export function tarihYaz(d: Girdi) { return yaz(d, { day: '2-digit', month: '2-digit', year: 'numeric' }); }

/** 25.12.2026 14:05: kişinin sistemde yaptığı işin zamanı */
export function tarihSaatYaz(d: Date): string;
export function tarihSaatYaz(d: Girdi): string | null;
export function tarihSaatYaz(d: Girdi) { return yaz(d, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }

export const donemYaz = (bas: Girdi, son: Girdi): string | null => [tarihYaz(bas), tarihYaz(son)].filter(Boolean).join(' - ') || null;
