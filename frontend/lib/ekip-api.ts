import type { IzindekiIs } from './izin-api';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

export type EkipModulu = 'audit' | 'control' | 'risk' | 'sanction';
/** Modül ekibini yöneten yetki */
export const EKIP_YONETICISI = { audit: 'AUDIT:STAFF_MANAGE', control: 'CONTROL:STAFF_MANAGE', risk: 'RISK:STAFF_MANAGE', sanction: 'SANCTION:MATCH_APPROVE' } as const;

import type { Kidem } from './profile-api';

export interface EkipUyesiGirisi { displayName: string; title: string; registerNumber: string; email: string; phoneNumber: string; jobStartDate: string; rol?: string }
export interface EkipUyesi {
    id: string; username: string; displayName: string; title: string | null; department: string | null; email: string | null; phoneNumber: string | null; registerNumber: string | null; jobStartDate: string | null;
    photoUrl: string | null; isActive: boolean; departureDate?: string | null; separationReason?: string | null; kidem?: Kidem; sertifikalar: string[]; roller: string[]; rol: string | null; duzenlenebilir: boolean;
}
/** Görevlendirme listelerinde seçilen kişi */
export interface EkipKisisi { id: string; displayName: string; title: string | null; department: string | null; photoUrl: string | null; isActive: boolean; roller: string[]; rolKodlari: string[] }

type KisiOzeti = { id: string; displayName: string; title: string | null };
export interface EgitimDurumu extends KisiOzeti { photoUrl: string | null; sertifikalar: string[]; tamamlanan: number; planlanan: number; oncekiYil: number; ucret: number | null }
export interface EgitimKatilimcisi extends KisiOzeti { durum: string; egitimId: string }
export interface EkipEgitimi { id: string; name: string; provider: string | null; startDate: string; endDate: string; hours: number | null; status: string; tahminiUcret: number | null; ucret: number | null; toplu: boolean; duzenlenebilir: boolean; katilimGirilebilir: boolean; kararBekliyor: boolean; katilimcilar: EgitimKatilimcisi[] }
export interface EgitimAtamasi { name: string; provider: string; startDate: string; endDate: string; hours: string; ucret: string; katilimcilar: string[] }

export interface EgitimCakismasi extends IzindekiIs { kisi: string }

export type YetkinlikModulu = 'audit' | 'control';
export interface YetkinlikAlani { alan: string; ad: string; aciklama: string }
export interface PersonelYetkinligi {
    id: string; displayName: string; title: string | null; photoUrl: string | null; registerNumber: string | null; sertifikalar: string[]; egitimler: { name: string; hours: number | null; endDate: string }[];
    puanlar: Record<string, number>; sonDegerlendirme: string | null;
}
export interface YetkinlikKaydi { id: string; alan: string; puan: number; onceki: number | null; gerekce: string; tarih: string; degerlendiren: string | null }

export type TakvimTuru = 'IZIN' | 'EGITIM' | 'GOREV';
export interface TakvimKisisi {
    id: string; displayName: string; title: string | null; izinGunu: number; egitimGunu: number; gorevGunu: number; calisilabilirGun: number;
    olaylar: { tur: TakvimTuru; ad: string; ilk: string; son: string; kayitId: string | null }[];
}

async function cagir<T>(yol: string, hata: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, hata);
    return res.json();
}

export const ekipApi = {
    liste: (m: EkipModulu) => cagir<EkipUyesi[]>(`ekip/${m}`, 'Ekip okunamadı.'),
    kisiler: (m: EkipModulu) => cagir<EkipKisisi[]>(`ekip/${m}/kisiler`, 'Personel listesi okunamadı.'),
    roller: (m: EkipModulu) => cagir<{ code: string; name: string }[]>(`ekip/${m}/roller`, 'Roller okunamadı.'),
    ekle: (m: EkipModulu, uye: EkipUyesiGirisi & { username: string }) => cagir<{ id: string; geciciSifre: string | null }>(`ekip/${m}`, 'Personel eklenemedi.', 'POST', uye),
    guncelle: (m: EkipModulu, id: string, uye: EkipUyesiGirisi) => cagir(`ekip/${m}/${id}`, 'Personel bilgileri kaydedilemedi.', 'PUT', uye),
    durum: (m: EkipModulu, id: string, aktif: boolean, gerekce?: string) => cagir(`ekip/${m}/${id}/durum`, 'Personelin durumu değiştirilemedi.', 'PUT', { aktif, gerekce }),
    takvim: (m: YetkinlikModulu, yil: number, ay: number) => cagir<{ ilk: string; son: string; ekip: TakvimKisisi[] }>(`ekip/${m}/takvim?yil=${yil}&ay=${ay}`, 'Takvim okunamadı.'),
    yetkinlikler: (m: YetkinlikModulu) => cagir<{ alanlar: YetkinlikAlani[]; ekip: PersonelYetkinligi[] }>(`ekip/${m}/yetkinlikler`, 'Yetkinlikler okunamadı.'),
    yetkinlikGecmisi: (m: YetkinlikModulu, id: string) => cagir<YetkinlikKaydi[]>(`ekip/${m}/${id}/yetkinlikler`, 'Değerlendirme geçmişi okunamadı.'),
    yetkinlikKaydet: (m: YetkinlikModulu, id: string, puanlar: { alan: string; puan: number }[], gerekce: string) => cagir(`ekip/${m}/${id}/yetkinlikler`, 'Değerlendirme kaydedilemedi.', 'PUT', { puanlar, gerekce }),
    egitimler: (m: EkipModulu, yil: number) => cagir<{ hedef: number | null; kisiler: EgitimDurumu[]; egitimler: EkipEgitimi[]; ucretler: { harcanan: number; planlanan: number; oncekiYil: number } | null }>(`ekip/${m}/egitimler?yil=${yil}`, 'Eğitimler okunamadı.'),
    egitimKaydet: (m: EkipModulu, egitim: EgitimAtamasi, id?: string) => cagir(`ekip/${m}/egitimler${id ? `/${id}` : ''}`, 'Eğitim kaydedilemedi.', id ? 'PUT' : 'POST', egitim),
    egitimCakismalari: (m: EkipModulu, sorgu: { katilimcilar: string[]; startDate: string; endDate: string; haric?: string }) => cagir<EgitimCakismasi[]>(`ekip/${m}/egitimler/cakismalar`, 'Çakışmalar okunamadı.', 'POST', sorgu),
    egitimKatilimi: (m: EkipModulu, id: string, katilanlar: string[], ucret: string) => cagir(`ekip/${m}/egitimler/${id}/katilim`, 'Katılım kaydedilemedi.', 'PUT', { katilanlar, ucret }),
    egitimIptal: (m: EkipModulu, id: string, gerekce: string, ucret?: string) => cagir(`ekip/${m}/egitimler/${id}`, 'Eğitim iptal edilemedi.', 'DELETE', { gerekce, ucret }),
};
