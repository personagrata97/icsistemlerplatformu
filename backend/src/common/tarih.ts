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

/** Türkiye saatine göre yıl, ay (0-11) ve yılın veritabanı aralığı */
const yerel = (t: Date) => new Date(t.getTime() + 3 * 3600_000);
export const yili = (t: Date) => yerel(t).getUTCFullYear();
export const ayi = (t: Date) => yerel(t).getUTCMonth();
export const buYil = () => yili(new Date());
/** Bugün, Türkiye saatine göre: 2027-01-01 */
export const bugunYaz = () => yerel(new Date()).toISOString().slice(0, 10);
/** Günün başlangıcı, Türkiye saatine göre */
export const gunBaslangici = (gun: string) => new Date(`${gun}T00:00:00+03:00`);
export const yilAraligi = (yil: number) => ({ gte: new Date(`${yil}-01-01T00:00:00+03:00`), lt: new Date(`${yil + 1}-01-01T00:00:00+03:00`) });

/** İki tarih arası; aynı günse tek tarih */
export const donemYaz = (bas: Girdi, son: Girdi): string | null => [...new Set([tarihYaz(bas), tarihYaz(son)].filter(Boolean))].join(' - ') || null;
