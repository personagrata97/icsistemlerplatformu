import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

export type EkipModulu = 'risk' | 'control';
export interface EkipUyesiGirisi { displayName: string; title: string; registerNumber: string; email: string; phoneNumber: string; jobStartDate: string; certifications: string[] }
export interface EkipUyesi {
    id: string; username: string; displayName: string; title: string | null; department: string | null; email: string | null; phoneNumber: string | null; registerNumber: string | null; jobStartDate: string | null;
    isActive: boolean; certifications: string[]; egitimSaati: number; roller: string[]; duzenlenebilir: boolean;
}

export type YetkinlikModulu = 'audit' | 'control';
export interface YetkinlikAlani { alan: string; ad: string; aciklama: string }
export interface PersonelYetkinligi {
    id: string; displayName: string; title: string | null; registerNumber: string | null; certifications: string[]; egitimler: { name: string; hours: number | null; endDate: string }[];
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
    liste: (m: EkipModulu) => cagir<EkipUyesi[]>(`${m}/team`, 'Ekip okunamadı.'),
    ekle: (m: EkipModulu, uye: EkipUyesiGirisi & { username: string }) => cagir(`${m}/team`, 'Personel eklenemedi.', 'POST', uye),
    guncelle: (m: EkipModulu, id: string, uye: EkipUyesiGirisi) => cagir(`${m}/team/${id}`, 'Personel bilgileri kaydedilemedi.', 'PUT', uye),
    durum: (m: EkipModulu, id: string, aktif: boolean) => cagir(`${m}/team/${id}/status`, 'Personelin durumu değiştirilemedi.', 'PUT', { aktif }),
    takvim: (m: YetkinlikModulu, yil: number, ay: number) => cagir<{ ilk: string; son: string; ekip: TakvimKisisi[] }>(`${m}/team/calendar?yil=${yil}&ay=${ay}`, 'Takvim okunamadı.'),
    yetkinlikler: (m: YetkinlikModulu) => cagir<{ alanlar: YetkinlikAlani[]; ekip: PersonelYetkinligi[] }>(`${m}/team/skills`, 'Yetkinlikler okunamadı.'),
    yetkinlikGecmisi: (m: YetkinlikModulu, id: string) => cagir<YetkinlikKaydi[]>(`${m}/team/${id}/skills`, 'Değerlendirme geçmişi okunamadı.'),
    yetkinlikKaydet: (m: YetkinlikModulu, id: string, puanlar: { alan: string; puan: number }[], gerekce: string) => cagir(`${m}/team/${id}/skills`, 'Değerlendirme kaydedilemedi.', 'PUT', { puanlar, gerekce }),
};
