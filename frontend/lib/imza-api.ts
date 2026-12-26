import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

/** backend/src/imza/imza.service.ts ile aynı tutulur */
export const IMZA = { BEKLIYOR: 'İmza Bekliyor', TAMAM: 'İmzalandı' } as const;

export interface Imza { id: string; ad: string | null; unvan: string; /** İmzanın adına atıldığı birim */ makam: string | null; aciklama: string | null; imzaTarihi: string | null; cikarmaGerekcesi: string | null }
export interface BelgeImzasi {
    id: string; ad: string; durum: string; yontem: 'SISTEM' | 'DISARIDA'; acilis: string;
    /** Sıra oturum sahibinde */ imzalayabilir: boolean; yonetebilir: boolean; imzalar: Imza[];
}

async function cagir<T>(yol: string, method = 'GET', govde?: object): Promise<T> {
    const yanit = await istek(`${API_BASE_URL}/${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!yanit.ok) throw await parseApiError(yanit, 'İmza işlemi tamamlanamadı.');
    const metin = await yanit.text();
    return (metin ? JSON.parse(metin) : null) as T;
}

export const imzaApi = {
    denetim: (id: string) => cagir<BelgeImzasi | null>(`audit/belgeler/denetim/${id}/imza`),
    denetimiAc: (id: string) => cagir<BelgeImzasi>(`audit/belgeler/denetim/${id}/imza`, 'POST'),
    kontrolRaporlari: () => cagir<Record<string, BelgeImzasi>>('control/belgeler/imzalar'),
    kontrolRaporunuAc: (id: string) => cagir(`control/belgeler/rapor/${id}/imza`, 'POST'),
    kontrolRaporunuKomiteyeGonder: (id: string) => cagir(`control/belgeler/rapor/${id}/komite`, 'POST'),
    imzala: (id: string, sifre: string) => cagir(`imza/${id}`, 'POST', { sifre }),
    cikar: (id: string, imzaId: string, gerekce: string) => cagir(`imza/${id}/imzacilar/${imzaId}/cikar`, 'POST', { gerekce }),
};
