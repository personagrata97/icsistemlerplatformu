import { AkisIslemi, akisKur } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';
import { AKTIF, PASIF } from './kontrol';

export type KontrolIslemi = 'DUZENLE' | 'YURURLUKTEN_KALDIR' | 'YURURLUGE_AL' | 'SIL';
export interface KontrolBaglami {
    ek?: EkDurum;
    durum: string;
    /** Bu kontrole bağlı test, eksiklik ve öz değerlendirme sayısı */
    bagliKayit: number;
    acikEksiklik: number;
}

/** Testi ya da değerlendirmesi olan kontrol silinmez, yürürlükten kaldırılır; geçmişi raporlarda kalır. */
export const KONTROL_ISLEMLERI: Record<KontrolIslemi, AkisIslemi<KontrolBaglami, null, 'FORM'>> = {
    DUZENLE: { ad: 'Düzenle', kayit: 'Kontrol güncellendi', kaynak: [AKTIF], yetki: ['CONTROL:EDIT'], gorunum: 'ikincil', pencere: 'FORM' },
    YURURLUKTEN_KALDIR: {
        ad: 'Yürürlükten Kaldır', kayit: 'Kontrol yürürlükten kaldırıldı', kaynak: [AKTIF], yetki: ['CONTROL:EDIT'], gorunum: 'kaldirma',
        not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
        bekle: b => (b.acikEksiklik ? `Bu kontrolün ${b.acikEksiklik} açık eksikliği var; önce eksiklikleri sonuçlandırın.` : null),
    },
    YURURLUGE_AL: { ad: 'Yürürlüğe Al', kayit: 'Kontrol yürürlüğe alındı', kaynak: [PASIF], yetki: ['CONTROL:EDIT'], gorunum: 'birincil' },
    SIL: {
        ad: 'Sil', kayit: 'Kontrol silindi', kaynak: [AKTIF, PASIF], yetki: ['CONTROL:DELETE'], gorunum: 'kaldirma', not: { etiket: 'Silme gerekçesi', zorunlu: true, enAz: 10 },
        kosul: b => b.bagliKayit === 0,
    },
};
export const kontrolAkisi = akisKur(KONTROL_ISLEMLERI, { kod: 'KONTROL', ad: 'Kontrol', modul: 'control', gorur: ['CONTROL:VIEW'], yol: [AKTIF, PASIF] }, { Aktif: 'Yürürlükte', Pasif: 'Yürürlükten Kaldırıldı' });
