import { AkisIslemi, akisKur } from '../../common/akis';
import type { EkDurum } from '../../common/akis-ayari/tanim';

export const EVREN = { AKTIF: 'Aktif', PASIF: 'Pasif' } as const;
export type EvrenIslemi = 'DEGERLENDIR' | 'DUZENLE' | 'PASIFE_AL' | 'ETKINLESTIR' | 'SIL';
export interface EvrenBaglami {
    ek?: EkDurum;
    durum: string;
    /** Birimin denetim ve plan kayıtları */
    bagliKayit: number;
    acikDenetim: number;
    /** Bağlı olduğu organizasyon birimi pasif */
    birimPasif: boolean;
}

/** Denetlenmiş ya da plana alınmış birim silinmez, pasife alınır; geçmişi raporlarda kalır. */
export const EVREN_ISLEMLERI: Record<EvrenIslemi, AkisIslemi<EvrenBaglami, null, 'DEGERLENDIRME' | 'FORM'>> = {
    DEGERLENDIR: { ad: 'Riski Değerlendir', kayit: 'Birimin riski değerlendirildi', kaynak: [EVREN.AKTIF], yetki: ['AUDIT:UNIVERSE_MANAGE'], gorunum: 'birincil', pencere: 'DEGERLENDIRME' },
    DUZENLE: { ad: 'Düzenle', kayit: 'Denetim evreni kaydı güncellendi', kaynak: [EVREN.AKTIF], yetki: ['AUDIT:UNIVERSE_MANAGE'], gorunum: 'ikincil', pencere: 'FORM' },
    PASIFE_AL: {
        ad: 'Pasife Al', kayit: 'Birim denetim evreninde pasife alındı', kaynak: [EVREN.AKTIF], yetki: ['AUDIT:UNIVERSE_MANAGE'], gorunum: 'kaldirma', not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
        bekle: b => (b.acikDenetim ? `Bu birimin ${b.acikDenetim} açık denetimi var. Önce bunları tamamlayın ya da iptal edin.` : null),
    },
    ETKINLESTIR: {
        ad: 'Etkinleştir', kayit: 'Birim denetim evreninde etkinleştirildi', kaynak: [EVREN.PASIF], yetki: ['AUDIT:UNIVERSE_MANAGE'], gorunum: 'birincil',
        bekle: b => (b.birimPasif ? 'Birim organizasyon yapısında pasif. Önce orada etkinleştirin.' : null),
    },
    SIL: {
        ad: 'Sil', kayit: 'Birim denetim evreninden silindi', kaynak: [EVREN.AKTIF, EVREN.PASIF], yetki: ['AUDIT:UNIVERSE_MANAGE'], gorunum: 'kaldirma', not: { etiket: 'Silme gerekçesi', zorunlu: true, enAz: 10 },
        kosul: b => b.bagliKayit === 0,
    },
};
export const evrenAkisi = akisKur(EVREN_ISLEMLERI, { kod: 'EVREN', ad: 'Denetim evreni kaydı', modul: 'audit', gorur: ['AUDIT:VIEW'], yol: [EVREN.AKTIF, EVREN.PASIF] });
