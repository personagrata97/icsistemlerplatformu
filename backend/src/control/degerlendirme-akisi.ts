import { AkisIslemi, akisKur } from '../common/akis';

export const DEGERLENDIRME = { BIRIMDE: 'BIRIMDE', YANITLANDI: 'YANITLANDI', ONAYLANDI: 'ONAYLANDI', IPTAL: 'IPTAL' } as const;
export const DEGERLENDIRME_ADI: Record<string, string> = { BIRIMDE: 'Birimde', YANITLANDI: 'Onay Bekliyor', ONAYLANDI: 'Onaylandı', IPTAL: 'İptal Edildi' };

export type DegerlendirmeIslemi = 'IPTAL_ET' | 'IADE_ET' | 'ONAYLA' | 'SURE_DEGISTIR' | 'YENIDEN_AC';
export interface DegerlendirmeBaglami { durum: string; yanitlayanId: string | null; /** Değerlendirmeden açılmış eksiklik sayısı */ eksiklik: number }

/** Öz değerlendirmeyi İç Kontrol başlatır, birim portaldan doldurur, İç Kontrol onaylar ya da iade eder. */
export const DEGERLENDIRME_ISLEMLERI: Record<DegerlendirmeIslemi, AkisIslemi<DegerlendirmeBaglami, null, 'SURE'>> = {
    IPTAL_ET: {
        ad: 'İptal Et', kayit: 'Öz değerlendirme iptal edildi', kaynak: [DEGERLENDIRME.BIRIMDE], yetki: ['CONTROL:ASSESSMENT_REVIEW'], gorunum: 'kaldirma', not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
    },
    SURE_DEGISTIR: { ad: 'Süreyi Değiştir', kayit: 'Öz değerlendirmenin son tarihi değiştirildi', kaynak: [DEGERLENDIRME.BIRIMDE], yetki: ['CONTROL:ASSESSMENT_REVIEW'], gorunum: 'ikincil', pencere: 'SURE' },
    IADE_ET: {
        ad: 'İade Et', kayit: 'Öz değerlendirme iade edildi', kaynak: [DEGERLENDIRME.YANITLANDI], yetki: ['CONTROL:ASSESSMENT_REVIEW'], gorunum: 'ikincil', not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 },
    },
    ONAYLA: {
        ad: 'Onayla', kayit: 'Öz değerlendirme onaylandı', kaynak: [DEGERLENDIRME.YANITLANDI], yetki: ['CONTROL:ASSESSMENT_REVIEW'], gorunum: 'birincil',
        engel: (b, u) => (b.yanitlayanId === u?.id ? 'Kendi doldurduğunuz değerlendirmeyi onaylayamazsınız.' : null),
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Onaylı öz değerlendirme yeniden açıldı', kaynak: [DEGERLENDIRME.ONAYLANDI], yetki: ['CONTROL:ASSESSMENT_REVIEW'], gorunum: 'ikincil', not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 },
        bekle: b => (b.eksiklik ? 'Bu değerlendirmeden eksiklik açılmış. Değerlendirme değişecekse önce eksikliği geri çekin.' : null),
    },
};
export const degerlendirmeAkisi = akisKur(DEGERLENDIRME_ISLEMLERI, DEGERLENDIRME_ADI);
