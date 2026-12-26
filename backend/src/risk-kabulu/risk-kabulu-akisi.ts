import { yetkiliMi } from '../auth/permission.util';
import { AkisIslemi, akisKur } from '../common/akis';
import type { EkDurum } from '../common/akis-ayari/tanim';

export const RISK_KABULU = {
    GORUSTE: 'GORUSTE', IADEDE: 'IADEDE', ONAYDA: 'ONAYDA', KABUL: 'KABUL', REDDEDILDI: 'REDDEDILDI', DURDURULDU: 'DURDURULDU', GERI_CEKILDI: 'GERI_CEKILDI', SONA_ERDI: 'SONA_ERDI',
} as const;
export const RISK_KABULU_ADI: Record<string, string> = {
    GORUSTE: 'Risk Yönetimi Görüşünde', IADEDE: 'Birimde Düzeltiliyor', ONAYDA: 'Yönetici Onayında', KABUL: 'Risk Kabul Edildi', REDDEDILDI: 'Reddedildi', DURDURULDU: 'Durduruldu', GERI_CEKILDI: 'Geri Çekildi', SONA_ERDI: 'Sona Erdi',
};
const { GORUSTE, IADEDE, ONAYDA, KABUL } = RISK_KABULU;
export const TALEP_SURUYOR: string[] = [GORUSTE, IADEDE, ONAYDA];
/** Aynı tebliğde yeniden talep açılmasını engelleyen sonuçlar */
export const TALEP_REDDEDILDI: string[] = [RISK_KABULU.REDDEDILDI, RISK_KABULU.DURDURULDU];

export const RISK_KABULU_BEKLIYOR = 'Birimin risk kabulü talebi henüz sonuçlanmadı.';

/** Risk Yönetiminin, Ayarlar'daki risk kabulü akışından değiştirdiği kurallar */
export const KURAL = { GENEL_MUDUR: 'GENEL_MUDUR', EN_UZUN_SURE: 'EN_UZUN_SURE' } as const;

export type RiskKabuluKaynagi = 'TEFTIS' | 'KONTROL';
export type RiskKabuluIslemi = 'GERI_CEK' | 'DUZELT' | 'IADE_ET' | 'OLUMLU_GORUS' | 'OLUMSUZ_GORUS' | 'ONAYLA' | 'ONAY_RED' | 'DURDUR' | 'SONA_ERDIR';
export interface RiskKabuluBaglami {
    ek?: EkDurum;
    durum: string;
    kaynak: RiskKabuluKaynagi;
    isteyenId: string;
    gorusVerenId: string | null;
    /** Talebi açan birim adına işlem yapabilenler */
    birimdeMi: (kullanici: any) => boolean;
    /** Sıradaki onayı verecek yönetici ve vekili */
    onaylayanlar: string[];
    /** Önceki kademede onay verenler */
    oncekiOnaylayanlar: string[];
}

const birimden = (b: RiskKabuluBaglami, u: any) => b.birimdeMi(u);
const onaylayan = (b: RiskKabuluBaglami, u: any) => b.onaylayanlar.includes(u?.id);
const gorusEngeli = (b: RiskKabuluBaglami, u: any) => (b.isteyenId === u?.id || b.birimdeMi(u) ? 'Kendi biriminizin talebine görüş veremezsiniz.' : null);
const onayEngeli = (b: RiskKabuluBaglami, u: any) => {
    if (b.isteyenId === u?.id || b.birimdeMi(u)) return 'Kendi biriminizin talebini onaylayamazsınız.';
    return b.gorusVerenId === u?.id || b.oncekiOnaylayanlar.includes(u?.id) ? 'Bu talebin önceki adımında görüş ya da onay verdiniz. Onayı başka bir yönetici verir.' : null;
};
const SAHIP = { TEFTIS: 'AUDIT:FINDING_APPROVE', KONTROL: 'CONTROL:DEFICIENCY_DECIDE' } as const;
const GEREKCE = { etiket: 'Gerekçe', zorunlu: true, enAz: 20 };

/**
 * Birim, gideremeyeceği riskin kabul edilmesini ister. Risk Yönetimi görüş verir, birimin bağlı olduğu en üst yönetici onaylar.
 * Bulguyu yazan modül riski kabul etmez, mevzuata aykırılık ya da suistimal varsa talebi durdurur.
 */
export const RISK_KABULU_ISLEMLERI: Record<RiskKabuluIslemi, AkisIslemi<RiskKabuluBaglami, null, 'TALEP'>> = {
    GERI_CEK: {
        ad: 'Talebi Geri Çek', kayit: 'Risk kabulü talebi geri çekildi', kaynak: TALEP_SURUYOR, yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'], gorunum: 'kaldirma', kosul: birimden,
        not: { etiket: 'Gerekçe', zorunlu: true, enAz: 10 },
    },
    DUZELT: { ad: 'Düzelt ve Gönder', kayit: 'Risk kabulü talebi düzeltildi', kaynak: [IADEDE], yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'], gorunum: 'birincil', kosul: birimden, pencere: 'TALEP' },
    IADE_ET: {
        ad: 'İade Et', kayit: 'Risk kabulü talebi iade edildi', kaynak: [GORUSTE], yetki: ['RISK:ACCEPTANCE_REVIEW'], gorunum: 'ikincil', not: { etiket: 'Eksik ya da düzeltilecek bilgi', zorunlu: true, enAz: 10 }, engel: gorusEngeli,
    },
    OLUMSUZ_GORUS: { ad: 'Olumsuz Görüş Ver', kayit: 'Risk kabulüne olumsuz görüş verildi', kaynak: [GORUSTE], yetki: ['RISK:ACCEPTANCE_REVIEW'], gorunum: 'tehlike', not: GEREKCE, engel: gorusEngeli },
    OLUMLU_GORUS: {
        ad: 'Olumlu Görüş Ver', kayit: 'Risk kabulüne olumlu görüş verildi', kaynak: [GORUSTE], yetki: ['RISK:ACCEPTANCE_REVIEW'], gorunum: 'birincil', not: GEREKCE, engel: gorusEngeli,
        ekOnay: { iade: 'IADE_ET', engel: gorusEngeli },
        bekle: b => (b.onaylayanlar.length ? null : 'Talebi onaylayacak yönetici tanımlı değil. Sistem yöneticisi birimin sorumlusunu Organizasyon Yapısı ekranından tanımlasın.'),
    },
    ONAY_RED: { ad: 'Reddet', kayit: 'Risk kabulü reddedildi', kaynak: [ONAYDA], yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'], gorunum: 'tehlike', kosul: onaylayan, not: GEREKCE, engel: onayEngeli },
    ONAYLA: { ad: 'Kabul Et ve İmzala', kayit: 'Risk kabulü onaylandı', kaynak: [ONAYDA], yetki: ['AUDIT:UNIT_RESPOND', 'CONTROL:UNIT_RESPOND'], gorunum: 'birincil', kosul: onaylayan, not: GEREKCE, sifre: true, engel: onayEngeli },
    DURDUR: {
        ad: 'Talebi Durdur', kayit: 'Risk kabulü talebi durduruldu', kaynak: TALEP_SURUYOR, yetki: ['AUDIT:FINDING_APPROVE', 'CONTROL:DEFICIENCY_DECIDE'], gorunum: 'kaldirma',
        kosul: (b, u) => yetkiliMi(u, SAHIP[b.kaynak]), not: { etiket: 'Mevzuata aykırılık ya da suistimalin açıklaması', zorunlu: true, enAz: 20 },
    },
    SONA_ERDIR: { ad: 'Kabulü Sona Erdir', kayit: 'Risk kabulü sona erdirildi', kaynak: [KABUL], yetki: ['RISK:ACCEPTANCE_REVIEW'], gorunum: 'ikincil', not: GEREKCE },
};
export const kaynakSahibi = (kaynak: RiskKabuluKaynagi) => SAHIP[kaynak];

export const riskKabuluAkisi = akisKur(RISK_KABULU_ISLEMLERI, {
    kod: 'RISK_KABULU', ad: 'Risk kabulü', modul: 'risk', gorur: ['RISK:VIEW'], yol: [GORUSTE, ONAYDA, KABUL],
    kurallar: [
        { kod: KURAL.GENEL_MUDUR, ad: 'Kritik riskte Genel Müdür Yardımcısından sonra Genel Müdür de onaylasın', varsayilan: 1, enAz: 0, enCok: 1, acKapa: true },
        { kod: KURAL.EN_UZUN_SURE, ad: 'Bir riskin kabul edilebileceği en uzun süre', varsayilan: 12, birim: 'ay', enAz: 1, enCok: 36 },
    ],
}, RISK_KABULU_ADI);
