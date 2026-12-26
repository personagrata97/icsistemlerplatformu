import { cagir } from './cagir';
import { sorguMetni } from './http';
import type { IslemKaydi } from './logs-api';

export interface YetkiSatiri { modul: string; modulAdi: string; ad: string }
export interface YetkiEtkisi { verilen: YetkiSatiri[]; kaldirilan: YetkiSatiri[]; cakisma: string[]; onay: { modul: string; kisiler: string[] }[] }
export interface Bekleyen { id: string; ad: string; created_at: string }
/** Onaya giden değişiklikte `onayda`, yerel hesabın şifresi verildiyse `geciciSifre` dolar. */
export interface TalepYaniti { onayda: boolean; geciciSifre?: string }

export const HESAP_DURUMU = { ETKIN: 'Aktif', PASIF: 'Pasif', KILITLI: 'Kilitli', GIRMEDI: 'Hiç giriş yapmadı', KULLANILMIYOR: '90 gündür girmedi' } as const;
/** backend/src/admin/yetki-talebi.service.ts ile aynı tutulur. */
export const TALEP_ADI = { ROL: 'Kullanıcının rolleri', YETKI: 'Rolün yetkileri', SIFRE: 'Şifre sıfırlama', KULLANICI_ADI: 'Kullanıcı adı değişikliği' } as const;
export const TALEP_DURUMU = ['Onay Bekliyor', 'Onaylandı', 'Reddedildi', 'Geri Çekildi'] as const;

export interface KisiBilgisi { displayName: string; title: string; registerNumber: string; email: string; phoneNumber: string; jobStartDate: string; birimId: string }
export interface KullaniciSatiri {
    id: string; username: string; displayName: string; title: string | null; department: string | null; registerNumber: string | null; email: string | null; phoneNumber: string | null; jobStartDate: string | null; photoUrl: string | null;
    isActive: boolean; isAdUser: boolean; kilitli: boolean; lastLoginAt: string | null; createdAt: string; geciciSifreBitis: string | null; departureDate: string | null; separationReason: string | null;
    roller: { id: string; name: string }[];
}
export type HesapIslemi = 'rol' | 'sifre' | 'sirketeBagla' | 'kullaniciAdi' | 'kilitAc' | 'oturumKapat' | 'pasif' | 'etkin' | 'sil';
export interface KullaniciDetayi extends KullaniciSatiri {
    birimId: string | null; yetkiler: YetkiSatiri[]; cakisma: string[]; bekleyen: Bekleyen[]; gecmis: IslemKaydi[]; acikOturum: number; acikIsler: { ad: string; sayi: number }[]; islemler: Record<HesapIslemi, boolean>;
}
export interface HesapSecenekleri { birimler: { id: string; name: string }[]; titles: string[]; roller: { id: string; name: string; description: string | null }[]; sirketHesabi: boolean; geciciSaat: number }

export interface RolSatiri { id: string; name: string; description: string | null; hazir: boolean; aktif: boolean; yetkiSayisi: number; kisiSayisi: number }
export interface RolYetkisi { permissionId: string; scope: string }
export interface KatalogYetkisi { id: string; modul: string; modulAdi: string; ad: string; kapsamli: boolean }
export interface RolDetayi {
    id: string; name: string; description: string | null; hazir: boolean; aktif: boolean; pasifNedeni: string | null; kendisi: boolean; katalog: KatalogYetkisi[]; yetkiler: RolYetkisi[]; varsayilan: RolYetkisi[] | null; cakisma: string[];
    kisiler: { id: string; displayName: string; title: string | null; department: string | null; photoUrl: string | null; isActive: boolean }[]; bekleyen: Bekleyen[]; gecmis: IslemKaydi[]; islemler: Record<'duzenle' | 'ad' | 'pasif' | 'etkin' | 'sil', boolean>;
}

export interface YetkiTalebi {
    id: string; tur: keyof typeof TALEP_ADI; hedefAd: string; hedefKullaniciId: string | null; hedefRolId: string | null; durum: string; gerekce: string; ozet: string; fark: Pick<YetkiEtkisi, 'verilen' | 'kaldirilan'>; cakisma: string[];
    onay: { modul: string; onaylayan: string | null; tarih: string | null; kisiler: string[]; benim: boolean }[]; isteyen: string; created_at: string; kararVeren: string | null; kararNotu: string | null; kararTarihi: string | null; onaylanir: boolean; geriCekilir: boolean;
}

interface Sayfa<T> { items: T[]; total: number; ozet: Record<string, number> }
interface Sorgu { page: number; pageSize: number; ara: string; sortBy: string; sortDir: string }

const K = 'admin/users', R = 'admin/roles', T = 'admin/yetki-talepleri';
export const kullaniciApi = {
    liste: (s: Sorgu & { durum: string; rol: string; birim: string }) => cagir<Sayfa<KullaniciSatiri> & { roller: { id: string; name: string }[]; birimler: string[] }>(`${K}?${sorguMetni({ ...s })}`, 'Kullanıcılar okunamadı.'),
    secenekler: () => cagir<HesapSecenekleri>(`${K}/secenekler`, 'Birim ve rol listesi okunamadı.'),
    getir: (id: string) => cagir<KullaniciDetayi>(`${K}/${id}`, 'Kullanıcı okunamadı.'),
    ekle: (g: KisiBilgisi & { username: string; yerel: boolean; roller: string[]; gerekce?: string }) => cagir<TalepYaniti & { id: string }>(K, 'Kullanıcı eklenemedi.', 'POST', g),
    guncelle: (id: string, g: KisiBilgisi) => cagir(`${K}/${id}`, 'Kullanıcı kaydedilemedi.', 'PUT', g),
    onizle: (id: string, tur: 'ROL' | 'SIFRE' | 'KULLANICI_ADI', roller?: string[]) => cagir<YetkiEtkisi>(`${K}/${id}/onizle`, 'Değişikliğin etkisi hesaplanamadı.', 'POST', { tur, roller }),
    roller: (id: string, roller: string[], gerekce: string) => cagir<TalepYaniti>(`${K}/${id}/roller`, 'Roller değiştirilemedi.', 'PATCH', { roller, gerekce }),
    yanitYetkisi: (id: string, gerekce: string) => cagir<TalepYaniti>(`${K}/${id}/yanit-yetkisi`, 'Rol verilemedi.', 'POST', { gerekce }),
    kullaniciAdi: (id: string, username: string, gerekce: string) => cagir<TalepYaniti>(`${K}/${id}/kullanici-adi`, 'Kullanıcı adı değiştirilemedi.', 'PATCH', { username, gerekce }),
    sifre: (id: string, gerekce: string) => cagir<TalepYaniti>(`${K}/${id}/sifre`, 'Şifre sıfırlanamadı.', 'POST', { gerekce }),
    islem: (id: string, yol: 'sirket-hesabi' | 'kilit-ac' | 'oturum-kapat' | 'pasif' | 'etkin', gerekce?: string) => cagir(`${K}/${id}/${yol}`, 'İşlem yapılamadı.', 'POST', { gerekce }),
    sil: (id: string, gerekce: string) => cagir(`${K}/${id}`, 'Kullanıcı silinemedi.', 'DELETE', { gerekce }),
};
export const rolApi = {
    liste: () => cagir<RolSatiri[]>(R, 'Roller okunamadı.'),
    getir: (id: string) => cagir<RolDetayi>(`${R}/${id}`, 'Rol okunamadı.'),
    kaydet: (id: string | null, g: { name: string; description: string; kaynakId?: string }) => cagir<{ id: string }>(id ? `${R}/${id}` : R, 'Rol kaydedilemedi.', id ? 'PUT' : 'POST', g),
    onizle: (id: string, yetkiler: RolYetkisi[]) => cagir<YetkiEtkisi>(`${R}/${id}/onizle`, 'Değişikliğin etkisi hesaplanamadı.', 'POST', { yetkiler }),
    yetkiler: (id: string, yetkiler: RolYetkisi[], gerekce: string) => cagir<TalepYaniti>(`${R}/${id}/yetkiler`, 'Yetkiler değiştirilemedi.', 'PATCH', { yetkiler, gerekce }),
    durum: (id: string, aktif: boolean, gerekce: string) => cagir(`${R}/${id}/${aktif ? 'etkin' : 'pasif'}`, 'Rolün durumu değiştirilemedi.', 'POST', { gerekce }),
    sil: (id: string, gerekce: string) => cagir(`${R}/${id}`, 'Rol silinemedi.', 'DELETE', { gerekce }),
};
export const talepApi = {
    liste: (s: Sorgu & { durum: string; tur: string }) => cagir<Sayfa<YetkiTalebi>>(`${T}?${sorguMetni({ ...s })}`, 'Yetki talepleri okunamadı.'),
    getir: (id: string) => cagir<YetkiTalebi>(`${T}/${id}`, 'Yetki talebi okunamadı.'),
    sonuclandir: (id: string, islem: 'ONAYLA' | 'REDDET' | 'GERI_CEK', not?: string) => cagir<{ tamam: boolean; geciciSifre?: string }>(`${T}/${id}`, 'Talep sonuçlandırılamadı.', 'POST', { islem, not }),
};
export const sifreDegistir = (eski: string, yeni: string) => cagir('auth/sifre', 'Şifre değiştirilemedi.', 'POST', { eski, yeni });
