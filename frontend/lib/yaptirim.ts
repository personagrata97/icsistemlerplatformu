export interface YaptirimListesi {
    id: string; kod: string; ad: string; kaynak: string | null; resmi: boolean; kayitSayisi: number; sonGuncelleme: string | null; yayinTarihi: string | null;
    durum: 'YUKLENMEDI' | 'ESKI' | 'GUNCEL';
}
export interface ListeKaydi {
    id: string; tur: string; adSoyad: string; digerAdlar: string[]; dogumTarihleri: string[]; kimlikler: string[]; uyruk: string | null; kararNo: string | null; aciklama: string | null;
    listeyeGirisTarihi: string | null; ekleyen: string | null; created_at: string;
}
export interface ListeGuncellemesi { id: string; dosyaAdi: string; yayinTarihi: string | null; kayitSayisi: number; eklenen: number; cikan: number; degisen: number; yukleyen: string; created_at: string }
export interface ListeRaporu {
    kod: string; ad: string; dosyaAdi: string; yayinTarihi: string | null; kayitSayisi: number; mevcut: number; eklenen: number; cikan: number; degisen: number;
    ornekler: { eklenen: string[]; cikan: string[]; degisen: string[] }; uyarilar: string[];
}
export interface TaramaSonucu { screeningId: string; tarananKayitSayisi: number; eslesmeSayisi: number; kesin: number }
export interface ListeYuklemeSonucu extends ListeRaporu { tarama: TaramaSonucu | null }
export interface SorguKaydi {
    id: string; ad: string; eslesenAd: string; liste: string; tur: string; kararNo: string | null; uyruk: string | null; aciklama: string | null; dogumTarihleri: string[]; skor: number; eslesmeTuru: string;
}
export interface Eslesme {
    id: string; skor: number; eslesmeTuru: string; durum: string; created_at: string; karariVeren: string | null; kararTarihi: string | null; gerekce: string | null; eslesenAd: string | null;
    musteri: { ad: string; kimlik: string; dogumTarihi: string | null; uyruk: string | null; tur: string };
    kayit: { ad: string; digerAdlar: string[]; dogumTarihleri: string[]; uyruk: string | null; kararNo: string | null; aciklama: string | null; tur: string; liste: string; listedenCikti: boolean };
}
export interface TaramaKaydi { id: string; tetikleyici: string; tarananKayitSayisi: number; eslesmeSayisi: number; baslangic: string; bitis: string | null; calistiran: string }
export interface TaramaAyari { id: string; kod: string; ad: string; aciklama: string; deger: string; varsayilan: string; birim: string; grup: 'YAPTIRIM' | 'SENARYO' | 'BILDIRIM'; minVal: number | null; maxVal: number | null; updated_at: string; guncelleyen: string }

export const KURUM_ICI_LISTE = 'INTERNAL_BLACK_LIST';
export const LISTE_DURUMU: Record<YaptirimListesi['durum'], string> = { YUKLENMEDI: 'Yüklenmedi', ESKI: 'Yenilenmeli', GUNCEL: 'Güncel' };
export const KAYIT_TURU: Record<string, string> = { GERCEK: 'Gerçek kişi', TUZEL: 'Tüzel kişi', DIGER: 'Gemi ya da uçak' };
export const ESLESME_TURU: Record<string, string> = { KIMLIK: 'Kimlik numarası', TAM: 'Ad', TAKMA_AD: 'Diğer ad', FONETIK: 'Adın farklı yazımı', BULANIK: 'Benzer ad' };
export const ESLESME_DURUMU: Record<string, string> = { ACIK: 'Yüksek Benzerlik', INCELEMEDE: 'İnceleme Bekliyor', DOGRULANDI: 'Eşleşme Doğrulandı', YANLIS_ESLESME: 'Yanlış Eşleşme' };
export const TARAMA_NEDENI: Record<string, string> = { PERIYODIK: 'Günlük tarama', MANUEL: 'Elle başlatılan tarama', VERI_YUKLEME: 'Veri yükleme', LISTE_GUNCELLEME: 'Liste yenileme', SORGU: 'Sorgu' };
export const secenekler = (sozluk: Record<string, string>) => Object.entries(sozluk).map(([value, label]) => ({ value, label }));

/** 1937-04-28, 1937 ya da 1935/1940 */
export const dogumYaz = (tarihler: string[]) => tarihler.map(t => t.split('/').map(p => (p.length === 10 ? p.split('-').reverse().join('.') : p)).join('-')).join(', ');
