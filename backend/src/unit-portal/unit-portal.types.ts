export const KAYNAKLAR = ['TEFTIS', 'KONTROL', 'RISK'] as const;
export type Kaynak = (typeof KAYNAKLAR)[number];

export type Asama = 'YANIT_BEKLIYOR' | 'AKSIYONDA' | 'INCELEMEDE' | 'KAPANDI';

export interface PortalKaydi {
    kaynak: Kaynak;
    id: string;
    kod: string | null;
    baslik: string;
    seviye: string;
    asama: Asama;
    tebligTarihi: Date | null;
    sonTarih: Date | null;
    gecikti: boolean;
}

export interface PortalDetayi extends PortalKaydi {
    denetim: string | null;
    bolumler: { baslik: string; metin: string }[];
    yanit: { gorus: string; aciklama: string; tarih: Date | null } | null;
    aksiyonlar: { id: string | null; tanim: string; termin: Date | null; sorumlu: string | null; durum: string | null }[];
    kanitlar: { id: string; ad: string; aciklama: string | null; tarih: Date; durum: 'BEKLIYOR' | 'KABUL' | 'RED'; redGerekcesi: string | null; indirilebilir: boolean }[];
    sureUzatmalar: { id: string; yeniTarih: string; gerekce: string; durum: string; not: string | null; tarih: Date }[];
    yazismalar: { id: string; gonderen: string; mesaj: string; tarih: Date }[];
    islemler: { yanitla: boolean; aksiyonEkle: boolean; kanitYukle: boolean; tamamla: boolean; sureUzat: boolean };
}
