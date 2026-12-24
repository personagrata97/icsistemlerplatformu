import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

export const EFOR = { TASLAK: 'Taslak', ONAYDA: 'Onay Bekliyor', ONAYLI: 'Onaylandı', REVIZYON: 'Revizyon Gerekli' } as const;
/** Kişinin değiştirebildiği ve onaya gönderebildiği kayıt */
export const eforAcik = (durum: string) => durum === EFOR.TASLAK || durum === EFOR.REVIZYON;

export type EforModulu = 'audit' | 'control';
/** Denetime bağlanmayan çalışma */
export const GOREV_DISI = ['Eğitim', 'İdari İş'];
export const CALISMA_TURLERI: Record<EforModulu, string[]> = {
    audit: ['Planlama', 'Saha Çalışması', 'Raporlama', 'Bulgu Takibi', ...GOREV_DISI],
    control: ['Planlama', 'Kontrol Testi', 'Raporlama', 'Eksiklik Takibi', ...GOREV_DISI],
};

export interface EforDenetimi { id: string; auditCode: string | null; title: string }
export interface Efor {
    id: string; userId: string; date: string; hours: number; activityType: string; description: string | null; status: string; managerNote: string | null; audit: EforDenetimi | null;
    user?: { displayName: string; title: string | null };
}
export interface EforGirisi { date: string; endDate?: string; hours: number; activityType: string; auditId?: string; description?: string }
export interface Eforum { kayitlar: Efor[]; denetimler: EforDenetimi[]; ozet: { yil: number; ay: number; onayda: number; gonderilecek: number } }
export interface EforlaPersonel { id: string; displayName: string; title: string | null; kendisi: boolean; toplam: number; gorev: number; gorevDisi: number; bekleyen: number; kayitlar: Efor[] }

export const saatYaz = (saat: number) => `${saat.toLocaleString('tr-TR')} saat`;

async function cagir<T>(yol: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/timesheets${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, 'Efor işlemi tamamlanamadı.');
    return res.json();
}
const modulu = (m: EforModulu) => m.toUpperCase();

export const eforApi = {
    benim: (m: EforModulu) => cagir<Eforum>(`?modul=${modulu(m)}`),
    ekle: (m: EforModulu, efor: EforGirisi) => cagir<{ adet: number }>('', 'POST', { ...efor, modul: modulu(m) }),
    duzenle: (m: EforModulu, id: string, efor: EforGirisi) => cagir(`/${id}`, 'PUT', { ...efor, modul: modulu(m) }),
    sil: (id: string) => cagir(`/${id}`, 'DELETE'),
    onayaGonder: (kayitlar: string[]) => cagir<{ adet: number }>('/submit', 'POST', { kayitlar }),
    denetimin: (auditId: string) => cagir<{ kayitlar: Efor[]; herkes: boolean; yazabilir: boolean }>(`/audit/${auditId}`),
    ekibin: (m: EforModulu, ay?: string) => cagir<{ ay: string; bekleyenAylar: string[]; ekip: EforlaPersonel[] }>(`/team?modul=${modulu(m)}${ay ? `&ay=${ay}` : ''}`),
    karar: (m: EforModulu, kayitlar: string[], karar: string, gerekce?: string) => cagir('/team/decision', 'PUT', { modul: modulu(m), kayitlar, karar, gerekce: gerekce?.trim() || undefined }),
};
