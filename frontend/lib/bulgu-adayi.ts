/** backend/src/audit/bulgu-adayi/bulgu-adayi.ts ile aynı tutulur. */
export const ADAY_KAYNAGI: Record<string, string> = { RISK_UYARISI: 'Risk Yönetimi', KONTROL_EKSIKLIGI: 'İç Kontrol ve Uyum' };
export const ADAY_DURUMU: Record<string, string> = { BEKLIYOR: 'Değerlendirme Bekliyor', BULGU: 'Bulgu Açıldı', GEREK_GORULMEDI: 'Gerek Görülmedi' };

export interface AdayAnahtari { kaynakTuru: string; kaynakId: string }

export interface BulguAdayi extends AdayAnahtari {
    kod: string | null;
    baslik: string;
    aciklama: string;
    birim: string | null;
    risk: string;
    tarih: string;
    durum: string;
    gerekce: string | null;
    kararVeren: string | null;
    kararTarihi: string | null;
    bulgu: { id: string; code: string | null } | null;
}

export interface AdayListesi { items: BulguAdayi[]; total: number; ozet: { bekleyen: number; bulguAcilan: number; gerekGorulmeyen: number } }
