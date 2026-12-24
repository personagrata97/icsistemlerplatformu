import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { gunu } from './alanlar';
import { istek } from './http';
import type { ProfileModuleKey } from './profile-api';

export const IZIN = { BEKLEMEDE: 'Beklemede', ONAYLI: 'Onaylandı', RET: 'Reddedildi', IPTAL: 'İptal Edildi' } as const;
export const IZIN_TURLERI = ['Yıllık İzin', 'Geçici Görevlendirme', 'Eğitim Görevlendirmesi', 'Sağlık Raporu', 'Mazeret İzni', 'Doğum ya da Babalık İzni', 'Evlilik İzni', 'Ölüm İzni', 'Ücretsiz İzin', 'İdari İzin'];
export const izinBekliyor = (durum: string) => durum === IZIN.BEKLEMEDE || durum === 'Planlandı';

/** Onaylı izin bugünü kapsıyor mu; son gün de izinlidir. */
export const bugunIzinde = (i: Pick<Izin, 'status' | 'startDate' | 'endDate'>) => i.status === IZIN.ONAYLI && i.startDate.slice(0, 10) <= gunu(new Date()) && i.endDate.slice(0, 10) >= gunu(new Date());

export type IzinModulu = Exclude<ProfileModuleKey, 'portal'>;
/** Modül ekibinin izinlerini karara bağlayan yetki */
export const IZIN_YONETICISI = { audit: 'AUDIT:STAFF_MANAGE', control: 'CONTROL:STAFF_MANAGE', risk: 'RISK:STAFF_MANAGE', sanction: 'SANCTION:MATCH_APPROVE' } as const;

export interface IzinGirisi { type: string; startDate: string; endDate: string; proxyUserId?: string; description?: string }
interface Kisi { id: string; displayName: string; title: string | null }
export interface Izin {
    id: string; type: string; startDate: string; endDate: string; status: string; description: string | null; managerNote: string | null; workdays?: number;
    proxyUser?: Kisi | null;
}
export interface EkipIzni extends Izin { user: Kisi; workdays: number; created_at: string }

async function cagir<T>(yol: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/leaves${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, 'İzin işlemi tamamlanamadı.');
    return res.json();
}

export const izinApi = {
    talepEt: (modul: IzinModulu, izin: IzinGirisi) => cagir('', 'POST', { ...izin, modul: modul.toUpperCase() }),
    geriCek: (id: string) => cagir(`/${id}`, 'DELETE'),
    ekip: (modul: IzinModulu) => cagir<EkipIzni[]>(`/team?modul=${modul.toUpperCase()}`),
    ekle: (kisiId: string, izin: IzinGirisi) => cagir(`/team/${kisiId}`, 'POST', izin),
    duzenle: (id: string, izin: IzinGirisi) => cagir(`/team/${id}`, 'PUT', izin),
    karar: (id: string, karar: string, gerekce?: string) => cagir(`/team/${id}/decision`, 'PUT', { karar, gerekce: gerekce?.trim() || undefined }),
};
