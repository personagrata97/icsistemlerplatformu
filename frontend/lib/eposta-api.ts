import { cagir } from './cagir';
import { sorguMetni } from './http';
import type { ModulKodu } from './navigation';

type Modul = ModulKodu | 'ethics';
/** backend/src/eposta/gonderici.service.ts ile aynı */
export const GONDERIM_DURUMU = { BEKLIYOR: 'Bekliyor', GONDERILDI: 'Gönderildi', GONDERILEMEDI: 'Gönderilemedi' } as const;
export type GonderimDurumu = keyof typeof GONDERIM_DURUMU;

export interface MetinSatiri { kod: string; ad: string; modul: Modul; aciklama: string; tur: 'EPOSTA' | 'YAZI'; acik: boolean; degisti: boolean }
export interface MetinIcerigi { konu: string; metin: string; acik: boolean }
export interface MetinDetayi extends MetinSatiri, MetinIcerigi { kapanmaz: boolean; alanlar: string[]; varsayilan: { konu: string; metin: string }; gecmis: any[] }
export interface Onizleme { hata: string | null; konu: string; html: string }
export interface GidenEposta {
    id: string; tarih: string; gonderim: string | null; modul: Modul; tur: string; durum: GonderimDurumu; deneme: number; hata: string | null;
    /** Etik Hat e-postasında konu ve alıcı gelmez */
    konu: string | null; kime: string[] | null; bilgi: string[];
}
export interface GidenListesi { items: GidenEposta[]; total: number; ozet: { gonderildi: number; bekliyor: number; gonderilemedi: number } }
export interface BaglantiDurumu { yontem: 'SMTP' | 'MICROSOFT365' | null; sunucu: string | null; gonderen: string | null; etikGonderen: string | null; eksik: string[]; etikKutu: { yontem: 'IMAP' | 'MICROSOFT365' | null; sonOkuma: string | null; hata: string | null; bekleyen: number } }

export const epostaApi = {
    metinler: () => cagir<MetinSatiri[]>('eposta/metinler', 'Metinler okunamadı.'),
    metin: (kod: string) => cagir<MetinDetayi>(`eposta/metinler/${kod}`, 'Metin okunamadı.'),
    onizle: (kod: string, m: MetinIcerigi) => cagir<Onizleme>(`eposta/metinler/${kod}/onizle`, 'Önizleme hazırlanamadı.', 'POST', m),
    kaydet: (kod: string, m: MetinIcerigi) => cagir(`eposta/metinler/${kod}`, 'Metin kaydedilemedi.', 'PUT', m),
    giden: (s: { page: number; pageSize: number; ara: string; durum: string; modul: string }) => cagir<GidenListesi>(`eposta/giden?${sorguMetni({ ...s })}`, 'Gönderilen e-postalar okunamadı.'),
    yeniden: (id: string) => cagir(`eposta/giden/${id}/yeniden`, 'E-posta yeniden gönderilemedi.', 'POST'),
    baglanti: () => cagir<BaglantiDurumu>('eposta/baglanti', 'Bağlantı bilgisi okunamadı.'),
    dene: (kime: string) => cagir<{ hata: string | null }>('eposta/dene', 'Deneme e-postası gönderilemedi.', 'POST', { kime }),
};
