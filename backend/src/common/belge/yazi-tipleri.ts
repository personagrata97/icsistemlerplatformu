/**
 * Belgelerde seçilebilen yazı tipleri. Microsoft yazı tiplerinin dosyası dağıtılamadığı için PDF'e, harf genişlikleri
 * aynı olan açık lisanslı karşılığı gömülür (Verdana'nın birebir karşılığı yoktur, en yakını kullanılır).
 * Word çıktısında yazı tipinin kendi adı yazar. Ekrandaki liste: frontend/lib/belge-bicimi.ts
 */
export const YAZI_TIPLERI = {
    Poppins: { N: 'Poppins-Regular', O: 'Poppins-Medium', Y: 'Poppins-SemiBold', K: 'Poppins-Bold', lira: true, en: 1 },
    Arial: { N: 'LiberationSans-Regular', O: 'LiberationSans-Regular', Y: 'LiberationSans-Bold', K: 'LiberationSans-Bold', lira: false, en: 1 },
    Calibri: { N: 'Carlito-Regular', O: 'Carlito-Regular', Y: 'Carlito-Bold', K: 'Carlito-Bold', lira: false, en: 1.08 },
    'Times New Roman': { N: 'LiberationSerif-Regular', O: 'LiberationSerif-Regular', Y: 'LiberationSerif-Bold', K: 'LiberationSerif-Bold', lira: false, en: 1.06 },
    Verdana: { N: 'DejaVuSans', O: 'DejaVuSans', Y: 'DejaVuSans-Bold', K: 'DejaVuSans-Bold', lira: true, en: 0.9 },
} as const;
export type YaziTipi = keyof typeof YAZI_TIPLERI;
export type Kalinlik = 'N' | 'O' | 'Y' | 'K';
export const yaziTipi = (ad?: string): YaziTipi => (ad && ad in YAZI_TIPLERI ? (ad as YaziTipi) : 'Arial');
