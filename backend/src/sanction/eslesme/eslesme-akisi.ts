import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';

/** ACIK: taramanın yüksek benzerlik bulduğu eşleşme. Kesin eşiğin altındakiler INCELEMEDE başlar. */
export const ESLESME = { ACIK: 'ACIK', INCELEMEDE: 'INCELEMEDE', ONAYDA: 'ONAYDA', DOGRULANDI: 'DOGRULANDI', YANLIS: 'YANLIS_ESLESME' } as const;
/** frontend/lib/yaptirim.ts ile aynı tutulur. */
export const ESLESME_ADI: Record<string, string> = { ACIK: 'Yüksek Benzerlik', INCELEMEDE: 'İnceleme Bekliyor', ONAYDA: 'Onay Bekliyor', DOGRULANDI: 'Eşleşme Doğrulandı', YANLIS_ESLESME: 'Yanlış Eşleşme' };
export const ESLESME_BEKLEYEN: string[] = [ESLESME.ACIK, ESLESME.INCELEMEDE];
/** Sonuçlanmamış eşleşmeler */
export const ESLESME_SURUYOR: string[] = [...ESLESME_BEKLEYEN, ESLESME.ONAYDA];

export type EslesmeIslemi = 'KARAR' | 'GERI_CEK' | 'IADE_ET' | 'ONAYLA' | 'YENIDEN_AC';
export interface EslesmeBaglami { ek?: EkDurum; durum: string; onerenId: string | null }

const gerekce = (etiket: string) => ({ etiket, zorunlu: true, enAz: 10 });

/** İnceleyen sonucu yazar; doğrulama ve yüksek benzerlikte "yanlış eşleşme" kararı ikinci yetkilinin onayıyla kesinleşir. */
export const ESLESME_ISLEMLERI: Record<EslesmeIslemi, AkisIslemi<EslesmeBaglami, null, 'KARAR'>> = {
    KARAR: { ad: 'Sonucu Kaydet', kayit: 'Eşleşme sonuçlandırıldı', kaynak: ESLESME_BEKLEYEN, yetki: ['SANCTION:MATCH_DECIDE'], gorunum: 'birincil', pencere: 'KARAR', not: gerekce('Gerekçe') },
    GERI_CEK: { ad: 'Geri Çek', kayit: 'Eşleşme önerisi geri çekildi', kaynak: [ESLESME.ONAYDA], yetki: ['SANCTION:MATCH_DECIDE'], gorunum: 'ikincil', kosul: (b, u) => b.onerenId === u?.id },
    IADE_ET: { ad: 'İade Et', kayit: 'Eşleşme incelemeye iade edildi', kaynak: [ESLESME.ONAYDA], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'ikincil', not: gerekce('Gerekçe'), kosul: (b, u) => b.onerenId !== u?.id },
    ONAYLA: { ad: 'Onayla', kayit: 'Eşleşme sonucu onaylandı', kaynak: [ESLESME.ONAYDA], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'birincil', kosul: (b, u) => b.onerenId !== u?.id, ekOnay: { iade: 'IADE_ET', engel: (b, u) => (b.onerenId === u?.id ? 'Sonucu siz yazdığınız için bu onayı başka bir yetkili verir.' : null) } },
    YENIDEN_AC: { ad: 'Yeniden İncele', kayit: 'Eşleşme yeniden incelemeye alındı', kaynak: [ESLESME.DOGRULANDI, ESLESME.YANLIS], yetki: ['SANCTION:MATCH_APPROVE'], gorunum: 'ikincil', not: gerekce('Gerekçe') },
};
export const eslesmeAkisi = akisKur(ESLESME_ISLEMLERI, {
    kod: 'YAPTIRIM_ESLESMESI', ad: 'Yaptırım eşleşmesi', modul: 'sanction', gorur: ['SANCTION:VIEW'], yol: [ESLESME.INCELEMEDE, ESLESME.ONAYDA, ESLESME.YANLIS],
}, ESLESME_ADI);
