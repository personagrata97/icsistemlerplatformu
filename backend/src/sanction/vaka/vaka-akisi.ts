import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';

export const VAKA = { INCELEMEDE: 'INCELEMEDE', KARARDA: 'KARARDA', HAZIRLIK: 'HAZIRLIK', HAZIR: 'HAZIR', BILDIRILDI: 'BILDIRILDI', KAPANDI: 'KAPANDI' } as const;
export const VAKA_ADI: Record<string, string> = {
    INCELEMEDE: 'İnceleniyor', KARARDA: 'Karar Bekliyor', HAZIRLIK: 'Bildirim Hazırlanıyor', HAZIR: 'Bildirime Hazır', BILDIRILDI: 'Bildirildi', KAPANDI: 'Bildirilmedi',
};
export const VAKA_BITTI: string[] = [VAKA.BILDIRILDI, VAKA.KAPANDI];
/** Bildirim süresi işleyen vakalar */
export const VAKA_ACIK: string[] = Object.values(VAKA).filter(d => !VAKA_BITTI.includes(d));
export const KARAR = { BILDIRILSIN: 'BILDIRILSIN', BILDIRILMESIN: 'BILDIRILMESIN' } as const;
export const KARAR_ADI: Record<string, string> = { BILDIRILSIN: 'MASAK’a bildirilsin', BILDIRILMESIN: 'Bildirilmesin' };

export type VakaIslemi = 'BILGI_DUZENLE' | 'ONER' | 'ONERIYI_GERI_CEK' | 'IADE_ET' | 'KARAR_VER' | 'TAMAMLA' | 'DUZELTMEYE_AL' | 'KARARI_GERI_AL' | 'BILDIRIMI_KAYDET' | 'BILDIRIMI_DUZELT' | 'EK_BILDIRIM' | 'YENIDEN_AC';
export interface VakaBaglami {
    ek?: EkDurum;
    durum: string;
    onerenId: string | null;
    /** Öneren dışında karar verebilecek biri var mı? */
    baskaYetkili: boolean;
    /** Bildirim dosyasında tamamlanmadan ilerlenemeyecek eksik sayısı */
    eksik: number;
}

const { INCELEMEDE, KARARDA, HAZIRLIK, HAZIR, BILDIRILDI, KAPANDI } = VAKA;
const gerekce = (etiket: string) => ({ etiket, zorunlu: true, enAz: 10 });

/**
 * Şüpheli işlem akışı: İnceleniyor → Karar Bekliyor → Bildirim Hazırlanıyor → Bildirime Hazır → Bildirildi ya da Bildirilmedi.
 * İnceleyen önerir, başka bir yetkili karar verir. Gönderilen bildirim geri alınamaz; yeni bilgi ek bildirimle gider.
 */
export const VAKA_ISLEMLERI: Record<VakaIslemi, AkisIslemi<VakaBaglami, null, 'BILGI' | 'ONERI' | 'KARAR' | 'BILDIRIM' | 'DUZELTME'>> = {
    BILGI_DUZENLE: { ad: 'Bilgileri Düzenle', kayit: 'Vaka bilgileri güncellendi', kaynak: [INCELEMEDE, KARARDA, HAZIRLIK, HAZIR], yetki: ['SANCTION:CASE_WORK'], gorunum: 'ikincil', pencere: 'BILGI' },
    ONER: { ad: 'Karar Öner', kayit: 'Karar önerildi', kaynak: [INCELEMEDE], yetki: ['SANCTION:CASE_WORK'], gorunum: 'birincil', pencere: 'ONERI' },
    ONERIYI_GERI_CEK: { ad: 'Öneriyi Geri Çek', kayit: 'Öneri geri çekildi', kaynak: [KARARDA], yetki: ['SANCTION:CASE_WORK'], gorunum: 'ikincil', kosul: (b, u) => b.onerenId === u?.id },
    IADE_ET: {
        ad: 'İncelemeye İade Et', kayit: 'Vaka incelemeye iade edildi', kaynak: [KARARDA], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'ikincil', not: gerekce('İade gerekçesi'),
        kosul: (b, u) => b.onerenId !== u?.id,
    },
    KARAR_VER: {
        ad: 'Karar Ver', kayit: 'Karar verildi', kaynak: [KARARDA], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'birincil', pencere: 'KARAR',
        ekOnay: { iade: 'IADE_ET', engel: (b, u) => (b.onerenId === u?.id ? 'Öneriyi siz yaptığınız için bu onayı başka bir yetkili verir.' : null) },
        engel: (b, u) => (b.onerenId === u?.id && b.baskaYetkili ? 'Öneriyi siz yaptığınız için kararı başka bir yetkili verir.' : null),
    },
    TAMAMLA: {
        ad: 'Dosyayı Tamamla', kayit: 'Bildirim dosyası tamamlandı', kaynak: [HAZIRLIK], yetki: ['SANCTION:CASE_WORK'], gorunum: 'birincil',
        bekle: b => (b.eksik ? `Bildirim dosyasında ${b.eksik} eksik var.` : null),
    },
    DUZELTMEYE_AL: { ad: 'Dosyayı Düzeltmeye Al', kayit: 'Bildirim dosyası düzeltmeye alındı', kaynak: [HAZIR], yetki: ['SANCTION:CASE_WORK'], gorunum: 'ikincil' },
    KARARI_GERI_AL: { ad: 'Kararı Geri Al', kayit: 'Bildirim kararı geri alındı', kaynak: [HAZIRLIK, HAZIR], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'kaldirma', not: gerekce('Geri alma gerekçesi') },
    BILDIRIMI_KAYDET: { ad: 'Bildirimi Kaydet', kayit: 'MASAK bildirimi kaydedildi', kaynak: [HAZIR], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'birincil', pencere: 'BILDIRIM' },
    BILDIRIMI_DUZELT: { ad: 'Bildirim Bilgilerini Düzelt', kayit: 'Bildirim bilgileri düzeltildi', kaynak: [BILDIRILDI], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'ikincil', pencere: 'DUZELTME' },
    EK_BILDIRIM: { ad: 'Ek Bildirim Başlat', kayit: 'Ek bildirim için vaka açıldı', kaynak: [BILDIRILDI], yetki: ['SANCTION:CASE_WORK'], gorunum: 'ikincil', not: gerekce('Ek bildirimin nedeni') },
    YENIDEN_AC: { ad: 'Yeniden Aç', kayit: 'Vaka yeniden açıldı', kaynak: [KAPANDI], yetki: ['SANCTION:CASE_DECIDE'], gorunum: 'ikincil', not: gerekce('Yeniden açma gerekçesi') },
};
export const vakaAkisi = akisKur(VAKA_ISLEMLERI, {
    kod: 'SUPHELI_ISLEM', ad: 'Şüpheli işlem', modul: 'sanction', gorur: ['SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE'], yol: [INCELEMEDE, KARARDA, HAZIRLIK, HAZIR, BILDIRILDI],
}, VAKA_ADI);
