import { yetkiliMi } from '../auth/permission.util';
import { AkisIslemi, akisKur } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';

export const TEST = { TASLAK: 'TASLAK', ONAYDA: 'ONAYDA', IADE: 'IADE', ONAYLANDI: 'ONAYLANDI' } as const;
export const TEST_ADI: Record<string, string> = { TASLAK: 'Taslak', ONAYDA: 'Onay Bekliyor', IADE: 'İade Edildi', ONAYLANDI: 'Onaylandı' };

export type TestIslemi = 'DUZENLE' | 'SIL' | 'ONAYA_GONDER' | 'IADE_ET' | 'ONAYLA' | 'EKSIKLIK_AC' | 'GERI_AL' | 'YENIDEN_AC';
export interface TestBaglami {
    ek?: EkDurum;
    durum: string;
    testiYapanId: string;
    kontrolSahibiId: string | null;
    sonuc: string | null;
    /** Testin tamamlanması için girilmemiş bilgiler */
    eksikler: string[];
    /** Testi yapan dışında onay verebilecek biri var mı? */
    baskaOnayci: boolean;
    eksiklikVar: boolean;
}

const yapan = (b: TestBaglami, u: any) => b.testiYapanId === u?.id;

/** Test akışı: Taslak → Onay Bekliyor → Onaylandı. İade edilen testi yapan kişi düzeltip yeniden gönderir. */
export const TEST_ISLEMLERI: Record<TestIslemi, AkisIslemi<TestBaglami, null, 'FORM' | 'EKSIKLIK'>> = {
    SIL: {
        ad: 'Sil', kayit: 'Kontrol testi silindi', kaynak: [TEST.TASLAK, TEST.IADE], yetki: ['CONTROL:TEST_EXECUTE', 'CONTROL:TEST_APPROVE'], gorunum: 'kaldirma', not: { etiket: 'Silme gerekçesi', zorunlu: true, enAz: 10 },
        // Testi yapan görevden ayrıldıysa yarım kalan testi yetkili kaldırır.
        kosul: (b, u) => yapan(b, u) || yetkiliMi(u, 'CONTROL:TEST_APPROVE'),
    },
    DUZENLE: { ad: 'Düzenle', kayit: 'Kontrol testi güncellendi', kaynak: [TEST.TASLAK, TEST.IADE], yetki: ['CONTROL:TEST_EXECUTE'], gorunum: 'ikincil', pencere: 'FORM', kosul: yapan },
    ONAYA_GONDER: {
        ad: 'Onaya Gönder', kayit: 'Kontrol testi onaya gönderildi', kaynak: [TEST.TASLAK, TEST.IADE], yetki: ['CONTROL:TEST_EXECUTE'], gorunum: 'birincil', kosul: yapan,
        bekle: b => (b.eksikler.length ? `Göndermeden önce tamamlayın: ${b.eksikler.join(', ')}.` : null),
    },
    GERI_AL: { ad: 'Geri Çek', kayit: 'Kontrol testi onaydan geri çekildi', kaynak: [TEST.ONAYDA], yetki: ['CONTROL:TEST_EXECUTE'], gorunum: 'ikincil', kosul: yapan },
    IADE_ET: {
        ad: 'İade Et', kayit: 'Kontrol testi iade edildi', kaynak: [TEST.ONAYDA], yetki: ['CONTROL:TEST_APPROVE'], gorunum: 'ikincil', not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 },
        kosul: (b, u) => !yapan(b, u) || !b.baskaOnayci,
    },
    ONAYLA: {
        ad: 'Onayla', kayit: 'Kontrol testi onaylandı', kaynak: [TEST.ONAYDA], yetki: ['CONTROL:TEST_APPROVE'], gorunum: 'birincil',
        ekOnay: { iade: 'IADE_ET', engel: (b, u) => (yapan(b, u) ? 'Kendi yaptığınız teste onay veremezsiniz.' : b.kontrolSahibiId && b.kontrolSahibiId === u?.id ? 'Sorumlusu olduğunuz kontrolün testine onay veremezsiniz.' : null) },
        engel: (b, u) => {
            if (b.kontrolSahibiId && b.kontrolSahibiId === u?.id) return 'Sorumlusu olduğunuz kontrolün testini onaylayamazsınız.';
            return yapan(b, u) && b.baskaOnayci ? 'Kendi yaptığınız testi başka bir yetkili onaylar.' : null;
        },
    },
    EKSIKLIK_AC: {
        ad: 'Eksiklik Aç', kayit: 'Test sonucundan eksiklik açıldı', kaynak: [TEST.ONAYLANDI], yetki: ['CONTROL:CREATE'], gorunum: 'birincil', pencere: 'EKSIKLIK',
        kosul: b => b.sonuc !== 'ETKIN' && !b.eksiklikVar,
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Onaylı kontrol testi yeniden açıldı', kaynak: [TEST.ONAYLANDI], yetki: ['CONTROL:TEST_APPROVE'], gorunum: 'ikincil', not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 },
        bekle: b => (b.eksiklikVar ? 'Bu testten eksiklik açılmış. Test değişecekse önce eksikliği geri çekin.' : null),
    },
};
export const testAkisi = akisKur(TEST_ISLEMLERI, {
    kod: 'KONTROL_TESTI', ad: 'Kontrol testi', modul: 'control', gorur: ['CONTROL:VIEW'], yol: [TEST.TASLAK, TEST.ONAYDA, TEST.ONAYLANDI],
}, TEST_ADI);
