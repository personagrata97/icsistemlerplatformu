import type { KatilmamaNoktasi, Nokta } from '../common/birim-gorusu';
import { YetkiKodu } from '../auth/permission-catalog';

export const KAYNAKLAR = ['TEFTIS', 'KONTROL', 'RISK'] as const;
export type Kaynak = (typeof KAYNAKLAR)[number];

export const KAYNAK_YETKISI: Record<Kaynak, YetkiKodu> = { TEFTIS: 'AUDIT:UNIT_RESPOND', KONTROL: 'CONTROL:UNIT_RESPOND', RISK: 'RISK:UNIT_RESPOND' };

export type Asama = 'YANIT_BEKLIYOR' | 'AKSIYONDA' | 'INCELEMEDE' | 'KAPANDI';

export const ASAMA_ADI: Record<Asama, string> = { YANIT_BEKLIYOR: 'Yanıt Bekliyor', AKSIYONDA: 'Aksiyon Sürüyor', INCELEMEDE: 'İnceleniyor', KAPANDI: 'Kapandı' };

export interface PortalKaydi {
    kaynak: Kaynak;
    id: string;
    birim: string;
    kod: string | null;
    baslik: string;
    seviye: string;
    asama: Asama;
    tebligTarihi: Date | null;
    sonTarih: Date | null;
    gecikti: boolean;
    /** Sonucu beklenen risk kabulü talebi */
    riskKabulu?: { id: string; durum: string } | null;
}

/** Birimde yapılan denetim. Yalnızca birimin bilmesi gereken bilgiler döner, denetimin iç alanları dönmez. */
export interface PortalDenetimi {
    id: string;
    no: string | null;
    ad: string;
    /** Kişinin adına yanıt verdiği birimlerden bu denetimle ilgili olanlar */
    birimler: string[];
    kapsam: string | null;
    donem: string | null;
    durum: string;
    baslangic: Date | string;
    bitis: Date | string | null;
    ekip: { ad: string; unvan: string | null; gorev: string }[];
    gozetim: string | null;
    bulgular: PortalKaydi[];
}

export interface PortalDetayi extends PortalKaydi {
    denetim: string | null;
    /** Birimin aksiyonlarına verebileceği en geç tarih; bulgunun kesinleşmiş termini */
    enGecTermin: Date | null;
    /** Yanıtı iade edildiyse nedeni */
    iadeGerekcesi: string | null;
    bolumler: { baslik: string; metin: string }[];
    yanit: { gorus: string; gorusKodu: string; aciklama: string; noktalar: KatilmamaNoktasi[]; degerlendirme: string | null; tarih: Date | null } | null;
    /** Kısmen katılan birimin seçebileceği noktalar */
    katilmamaNoktalari: { kod: Nokta; ad: string }[];
    /** Birim tespite itiraz edemiyorsa nedeni */
    itirazEngeli?: string | null;
    aksiyonlar: { id: string | null; tanim: string; termin: Date | null; sorumlu: string | null; durum: string | null }[];
    kanitlar: { id: string; ad: string; aciklama: string | null; tarih: Date; durum: 'BEKLIYOR' | 'KABUL' | 'RED'; redGerekcesi: string | null; indirilebilir: boolean; aksiyon?: string | null }[];
    sureUzatmalar: { id: string; yeniTarih: string; gerekce: string; durum: string; not: string | null; ustOnaylayan: string | null; tarih: Date }[];
    yazismalar: { id: string; gonderen: string; mesaj: string; tarih: Date }[];
    islemler: { yanitla: boolean; aksiyonEkle: boolean; kanitYukle: boolean; tamamla: boolean; sureUzat: boolean; riskKabulu?: boolean };
    /** Son tebliğden sonra reddedilen ya da kabul edilen risk kabulü talebi */
    kabulSonucu?: { id: string; durum: string; sonucNotu: string | null; /** Birim bu sonuçtan sonra yanıt vermedi */ yeni: boolean } | null;
    /** Kayıt, yanıtı iade edildiği için değil risk kabulü sona erdiği için yeniden açıldı */
    kabulSonaErdi?: boolean;
}
