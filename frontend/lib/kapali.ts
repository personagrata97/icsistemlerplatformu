/**
 * Kapalı düğmenin ve alanın nedeni. `disabled` alanına bu cümle verilir, üzerine gelince ipucunda görünür;
 * nedeni yazılmamış kapalı düğme derlenmez. Yalnızca bir işlem sürdüğü için kapalı olanlar `bekle` alır.
 */
export type KapaliNeden = string | false | null | undefined;

/** Yapılmamış adımların hepsi alt alta yazılır. Eksik yoksa düğme açıktır. */
export const eksikler = (...adimlar: KapaliNeden[]): string | null => adimlar.filter(Boolean).join('\n') || null;

/** yazin(gerekce, 'Gerekçeyi', 10) → "Gerekçeyi yazın (en az 10 karakter)." */
export const yazin = (metin: string | null | undefined, neyi: string, enAz = 1): KapaliNeden =>
    (metin ?? '').trim().length < enAz && `${neyi} yazın${enAz > 3 ? ` (en az ${enAz} karakter)` : ''}.`;

export const DEGISIKLIK_YOK = 'Henüz bir değişiklik yapmadınız.';
export const ONCE_KAYDEDIN = 'Önce yaptığınız değişiklikleri kaydedin.';
