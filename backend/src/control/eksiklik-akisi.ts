import { AkisIslemi, akisKur } from '../common/akis';
import { GORUS, KISMI_NOT, yanitSahibiEngeli } from '../common/birim-gorusu';
import { tarihYaz } from '../common/tarih';
import type { EkDurum } from '../common/akis-ayari/tanim';
import { RISK_KABULU_BEKLIYOR } from '../risk-kabulu/risk-kabulu-akisi';

export const EKSIKLIK = {
    TASLAK: 'TASLAK', BIRIMDE: 'BIRIMDE', YANITLANDI: 'YANITLANDI', UST_YONETIMDE: 'UST_YONETIMDE', AKSIYONDA: 'AKSIYONDA', KAPANDI: 'KAPANDI', IPTAL: 'IPTAL',
} as const;
export const EKSIKLIK_ADI: Record<string, string> = {
    TASLAK: 'Taslak', BIRIMDE: 'Birim Yanıtı Bekleniyor', YANITLANDI: 'Birim Yanıtladı', UST_YONETIMDE: 'Üst Yönetim Kararında', AKSIYONDA: 'Aksiyon Sürüyor', KAPANDI: 'Kapandı', IPTAL: 'Geri Çekildi',
};
export const EKSIKLIK_BITTI: string[] = [EKSIKLIK.KAPANDI, EKSIKLIK.IPTAL];
/** Süreci devam eden, birime iletilmiş ya da iletilecek eksiklikler */
export const EKSIKLIK_ACIK: string[] = Object.values(EKSIKLIK).filter(d => !EKSIKLIK_BITTI.includes(d));

export type EksiklikIslemi = 'DUZENLE' | 'SIL' | 'BIRIME_GONDER' | 'YANITI_IADE_ET' | 'PLANI_KABUL_ET' | 'UST_YONETIME_SUN' | 'KARAR_GIR' | 'AKSIYON_EKLE' | 'GERI_CEK' | 'KAPAT'
    | 'DUZELTMEYE_AL' | 'SURE_DEGISTIR' | 'KARARI_DUZELT' | 'YENIDEN_AC';
export interface EksiklikBaglami {
    ek?: EkDurum;
    durum: string;
    acanId: string;
    /** Açan dışında birime gönderebilecek biri var mı? */
    baskaYetkili: boolean;
    gorus: string | null;
    yanitlayanId?: string | null;
    bitmemisAksiyon: number;
    tamamlananAksiyon: number;
    /** Üst yönetim kararı girilmiş */
    kararVar: boolean;
    /** Birimden yanıt bekleniyorsa ve süresi dolmadıysa son yanıt günü */
    yanitBekleniyor?: Date | null;
    /** Birimin istediği risk kabulü sonuçlanmadı */
    bekleyenKabul?: boolean;
}

const { TASLAK, BIRIMDE, YANITLANDI, UST_YONETIMDE, AKSIYONDA, KAPANDI } = EKSIKLIK;
const yanitEngeli = (b: EksiklikBaglami, u: any) => (b.bekleyenKabul ? RISK_KABULU_BEKLIYOR : yanitSahibiEngeli(b.yanitlayanId, u?.id));
const katilmadi = (b: EksiklikBaglami) => b.gorus !== null && b.gorus !== 'KATILIYOR';

/**
 * Eksiklik akışı: Taslak → Birim Yanıtı Bekleniyor → Birim Yanıtladı → Aksiyon Sürüyor → Kapandı.
 * Birimle uzlaşılamazsa ya da birim süresinde yanıt vermezse karar üst yönetimindir. Birimin yanıtı ve aksiyonları yalnızca birim ekranından gelir.
 */
export const EKSIKLIK_ISLEMLERI: Record<EksiklikIslemi, AkisIslemi<EksiklikBaglami, null, 'FORM' | 'GONDER' | 'KARAR' | 'AKSIYON' | 'SURE'>> = {
    SIL: { ad: 'Sil', kayit: 'Eksiklik silindi', kaynak: [TASLAK], yetki: ['CONTROL:CREATE'], gorunum: 'kaldirma', not: { etiket: 'Silme gerekçesi', zorunlu: true, enAz: 10 } },
    DUZENLE: { ad: 'Düzenle', kayit: 'Eksiklik güncellendi', kaynak: [TASLAK], yetki: ['CONTROL:CREATE', 'CONTROL:EDIT'], gorunum: 'ikincil', pencere: 'FORM' },
    BIRIME_GONDER: {
        ad: 'Birime Gönder', kayit: 'Eksiklik birime gönderildi', kaynak: [TASLAK], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'birincil', pencere: 'GONDER',
        engel: (b, u) => (b.acanId === u?.id && b.baskaYetkili ? 'Kendi açtığınız eksikliği birime başka bir yetkili gönderir.' : null),
    },
    GERI_CEK: {
        ad: 'Geri Çek', kayit: 'Eksiklik geri çekildi', kaynak: [BIRIMDE, YANITLANDI, UST_YONETIMDE, AKSIYONDA], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'kaldirma',
        not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
    },
    DUZELTMEYE_AL: {
        ad: 'Düzeltmeye Al', kayit: 'Eksiklik düzeltilmek üzere geri alındı', kaynak: [BIRIMDE], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil', not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
        kosul: b => b.gorus === null,
    },
    SURE_DEGISTIR: { ad: 'Yanıt Süresini Değiştir', kayit: 'Son yanıt tarihi değiştirildi', kaynak: [BIRIMDE], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil', pencere: 'SURE' },
    YANITI_IADE_ET: {
        ad: 'Yanıtı İade Et', kayit: 'Birim yanıtı iade edildi', kaynak: [YANITLANDI], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil', not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 }, engel: yanitEngeli,
    },
    UST_YONETIME_SUN: {
        ad: 'Üst Yönetime Sun', kayit: 'Eksiklik üst yönetime sunuldu', kaynak: [BIRIMDE, YANITLANDI], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil',
        not: { etiket: 'İç Kontrolün görüşü', zorunlu: true, enAz: 10 }, kosul: b => b.durum === BIRIMDE || katilmadi(b), engel: yanitEngeli,
        // Birim yanıt vermezse kayıt birimde kalmaz, süresi dolunca üst yönetime sunulur.
        bekle: b => (b.durum === BIRIMDE && b.yanitBekleniyor ? `Birimin yanıt süresi ${tarihYaz(b.yanitBekleniyor)} tarihinde doluyor.` : null),
    },
    PLANI_KABUL_ET: {
        ad: 'Planı Kabul Et', kayit: 'Aksiyon planı kabul edildi', kaynak: [YANITLANDI], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'birincil', kosul: b => b.gorus !== 'KATILMIYOR',
        kosulluNot: b => (b.gorus === GORUS.KISMEN ? KISMI_NOT : null), engel: yanitEngeli,
        bekle: b => (b.bitmemisAksiyon + b.tamamlananAksiyon ? null : 'Birim aksiyon bildirmedi.'),
    },
    KARAR_GIR: { ad: 'Kararı Gir', kayit: 'Üst yönetim kararı girildi', kaynak: [UST_YONETIMDE], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'birincil', pencere: 'KARAR', engel: yanitEngeli },
    KARARI_DUZELT: { ad: 'Kararı Düzelt', kayit: 'Üst yönetim kararı düzeltildi', kaynak: [AKSIYONDA], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil', pencere: 'KARAR', kosul: b => b.kararVar },
    AKSIYON_EKLE: { ad: 'Aksiyon Ekle', kayit: 'Eksikliğe aksiyon eklendi', kaynak: [AKSIYONDA], yetki: ['CONTROL:EDIT'], gorunum: 'ikincil', pencere: 'AKSIYON' },
    KAPAT: {
        ad: 'Kapat', kayit: 'Eksiklik kapatıldı', kaynak: [AKSIYONDA], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'birincil', not: { etiket: 'Kapanış değerlendirmesi', zorunlu: true, enAz: 10 }, ekOnay: { engel: yanitEngeli }, engel: yanitEngeli,
        bekle: b => {
            if (b.bitmemisAksiyon) return `Kapatmak için ${b.bitmemisAksiyon} aksiyonun daha tamamlanması gerekir.`;
            return b.tamamlananAksiyon ? null : 'Tamamlanmış aksiyonu olmayan eksiklik kapatılamaz.';
        },
    },
    YENIDEN_AC: { ad: 'Yeniden Aç', kayit: 'Eksiklik yeniden açıldı', kaynak: [KAPANDI], yetki: ['CONTROL:DEFICIENCY_DECIDE'], gorunum: 'ikincil', not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 } },
};
export const eksiklikAkisi = akisKur(EKSIKLIK_ISLEMLERI, {
    kod: 'KONTROL_EKSIKLIGI', ad: 'Kontrol eksikliği', modul: 'control', gorur: ['CONTROL:VIEW'], yol: [TASLAK, BIRIMDE, YANITLANDI, AKSIYONDA, KAPANDI],
}, EKSIKLIK_ADI);
