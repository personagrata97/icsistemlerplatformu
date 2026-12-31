import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { gunu } from './alanlar';
import { istek } from './http';
import type { CalismaModulu } from './profile-api';

export const IZIN = { BEKLEMEDE: 'Beklemede', ONAYLI: 'Onaylandı', RET: 'Reddedildi', IPTAL: 'İptal Edildi' } as const;
export const izinBekliyor = (durum: string) => durum === IZIN.BEKLEMEDE || durum === 'Planlandı';

/** Onaylı izin bugünü kapsıyor mu; son gün de izinlidir. */
export const bugunIzinde = (i: Pick<Izin, 'status' | 'startDate' | 'endDate'>) => i.status === IZIN.ONAYLI && i.startDate.slice(0, 10) <= gunu(new Date()) && i.endDate.slice(0, 10) >= gunu(new Date());

/** Başlamamış onaylı izinden vazgeçilir, bekleyen talep geri çekilir. */
export const izinGeriCekilir = (i: Pick<Izin, 'status' | 'startDate'>) => izinBekliyor(i.status) || (i.status === IZIN.ONAYLI && i.startDate.slice(0, 10) > gunu(new Date()));

export type IzinModulu = CalismaModulu;
/** Modül ekibinin izinlerini ekip yöneticisi onaylar. */
export { EKIP_YONETICISI as IZIN_YONETICISI } from './ekip-api';

export interface IzinGirisi { type: string; startDate: string; endDate: string; proxyUserId?: string; description?: string }
interface Kisi { id: string; displayName: string; title: string | null; photoUrl: string | null }
export interface Izin {
    id: string; type: string; startDate: string; endDate: string; status: string; description: string | null; managerNote: string | null; workdays?: number;
    proxyUser?: Kisi | null; created_at: string; kararVeren: string | null; kararTarihi: string | null;
}
/** Kişinin izin tarihlerindeki görevi ya da eğitimi */
export interface IzindekiIs { tur: 'GOREV' | 'EGITIM' | 'IZIN'; ad: string; ilk: string; son: string }
export interface IzinOnizleme { isGunu: number; onaylayanlar: string[]; isler: IzindekiIs[] }
export interface IzinEtkisi { ekip: number; onaylayanlar: string[]; isler: IzindekiIs[]; izinliler: { ad: string; ilk: string; son: string; bekliyor: boolean }[] }
export interface EkipIzni extends Izin { user: Kisi; workdays: number }

async function cagir<T>(yol: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/leaves${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, 'İzin işlemi tamamlanamadı.');
    return res.json();
}

export const izinApi = {
    talepEt: (modul: IzinModulu, izin: IzinGirisi) => cagir('', 'POST', { ...izin, modul: modul.toUpperCase() }),
    geriCek: (id: string) => cagir(`/${id}`, 'DELETE'),
    onizle: (modul: IzinModulu, startDate: string, endDate: string) => cagir<IzinOnizleme>(`/preview?${new URLSearchParams({ modul: modul.toUpperCase(), startDate, endDate })}`),
    etkisi: (id: string) => cagir<IzinEtkisi>(`/team/${id}/impact`),
    ekip: (modul: IzinModulu) => cagir<EkipIzni[]>(`/team?modul=${modul.toUpperCase()}`),
    kisinin: (kisiId: string) => cagir<EkipIzni[]>(`/team/${kisiId}`),
    ekle: (kisiId: string, izin: IzinGirisi) => cagir(`/team/${kisiId}`, 'POST', izin),
    duzenle: (id: string, izin: IzinGirisi) => cagir(`/team/${id}`, 'PUT', izin),
    karar: (id: string, karar: string, gerekce?: string) => cagir(`/team/${id}/decision`, 'PUT', { karar, gerekce: gerekce?.trim() || undefined }),
};
