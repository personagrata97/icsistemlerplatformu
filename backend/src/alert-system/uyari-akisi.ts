import { AkisIslemi, akisKur } from '../common/akis';
import { yanitSahibiEngeli } from '../common/birim-gorusu';
import type { EkDurum } from '../common/akis-ayari/tanim';

/** frontend/lib/risk-uyari.ts ile aynı tutulur. */
export const UYARI = {
    ACIK: 'OPEN',
    ATANDI: 'ASSIGNED',
    YANITLANDI: 'RESPONSE_SUBMITTED',
    AKSIYONDA: 'IN_ACTION',
    KAPANDI: 'CLOSED',
    ARSIV: 'ARCHIVED',
} as const;
export const UYARI_ADI: Record<string, string> = {
    OPEN: 'Yeni', ASSIGNED: 'Birim Yanıtı Bekleniyor', RESPONSE_SUBMITTED: 'Birim Yanıtladı', IN_ACTION: 'Aksiyon Sürüyor', CLOSED: 'Kapandı', ARCHIVED: 'Arşivlendi',
};
export const UYARI_BITTI: string[] = [UYARI.KAPANDI, UYARI.ARSIV];

export type UyariIslemi = 'BIRIME_ATA' | 'YANITI_IADE_ET' | 'AKSIYON_EKLE' | 'KAPAT' | 'BIRIMDEN_GERI_AL' | 'YENIDEN_AC';
export interface UyariBaglami {
    ek?: EkDurum;
    durum: string;
    yanitlayanId?: string | null;
    bitmemisAksiyon: number;
    tamamlananAksiyon: number;
    /** Gösterge son hesaplamada limitin içine döndü */
    normaleDondu: boolean;
    /** Göstergenin bu uyarıdan sonra açılmış başka uyarısı var */
    baskaAcik: boolean;
}

const yanitEngeli = (b: UyariBaglami, u: any) => yanitSahibiEngeli(b.yanitlayanId, u?.id);

/**
 * Uyarı akışı: Yeni → Birim Yanıtı Bekleniyor → Birim Yanıtladı → Aksiyon Sürüyor → Kapandı.
 * Uyarı, birimin aksiyonu belgesiyle tamamlanınca ya da gösterge limitin içine dönünce kapatılabilir.
 */
export const UYARI_ISLEMLERI: Record<UyariIslemi, AkisIslemi<UyariBaglami, null, 'ATA' | 'AKSIYON'>> = {
    BIRIME_ATA: {
        ad: 'Birime Ata', kayit: 'Uyarı birime atandı', kaynak: [UYARI.ACIK, UYARI.ATANDI], yetki: ['RISK:EDIT'], gorunum: 'ikincil', pencere: 'ATA',
    },
    BIRIMDEN_GERI_AL: {
        ad: 'Birimden Geri Al', kayit: 'Uyarı birimden geri alındı', kaynak: [UYARI.ATANDI], yetki: ['RISK:EDIT'], gorunum: 'kaldirma',
        not: { etiket: 'Geri alma gerekçesi', zorunlu: true, enAz: 10 },
    },
    YANITI_IADE_ET: {
        ad: 'Yanıtı İade Et', kayit: 'Birim yanıtı iade edildi', kaynak: [UYARI.YANITLANDI], yetki: ['RISK:EDIT'], gorunum: 'ikincil',
        not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 }, engel: yanitEngeli,
    },
    AKSIYON_EKLE: {
        ad: 'Aksiyon Ekle', kayit: 'Uyarıya aksiyon eklendi', kaynak: [UYARI.YANITLANDI, UYARI.AKSIYONDA], yetki: ['RISK:EDIT'], gorunum: 'ikincil', pencere: 'AKSIYON',
    },
    KAPAT: {
        ad: 'Kapat', kayit: 'Uyarı kapatıldı', kaynak: [UYARI.ACIK, UYARI.ATANDI, UYARI.YANITLANDI, UYARI.AKSIYONDA], yetki: ['RISK:ALERT_CLOSE'], gorunum: 'birincil',
        not: { etiket: 'Kapatma gerekçesi', zorunlu: true, enAz: 10 },
        ekOnay: { engel: yanitEngeli }, engel: yanitEngeli,
        bekle: b => {
            if (b.bitmemisAksiyon) return `Kapatmak için ${b.bitmemisAksiyon} aksiyonun daha tamamlanması gerekir.`;
            return b.tamamlananAksiyon || b.normaleDondu ? null : 'Uyarı, birimin aksiyonu tamamlanınca ya da gösterge limitin içine dönünce kapatılabilir.';
        },
    },
    YENIDEN_AC: {
        ad: 'Yeniden Aç', kayit: 'Uyarı yeniden açıldı', kaynak: [UYARI.KAPANDI], yetki: ['RISK:ALERT_CLOSE'], gorunum: 'ikincil',
        not: { etiket: 'Yeniden açma gerekçesi', zorunlu: true, enAz: 10 },
        // Göstergenin tek açık uyarısı olur.
        bekle: b => (b.baskaAcik ? 'Bu göstergenin daha yeni bir açık uyarısı var. İşlemlere o uyarıdan devam edin.' : null),
    },
};

export const uyariAkisi = akisKur(UYARI_ISLEMLERI, {
    kod: 'RISK_UYARISI', ad: 'Risk uyarısı', modul: 'risk', gorur: ['RISK:VIEW'], yol: [UYARI.ACIK, UYARI.ATANDI, UYARI.YANITLANDI, UYARI.AKSIYONDA, UYARI.KAPANDI],
}, UYARI_ADI);
