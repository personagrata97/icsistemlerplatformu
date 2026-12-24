import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import type { BelgeImzasi } from './imza-api';
import { istek, UZUN_ISLEM } from './http';

export interface HazirRapor {
    id: string; type: string; typeName: string; reportNo: string | null; title: string; period: string | null; periodName: string | null; summary: string | null;
    word: boolean; generatedById: string | null; generatedBy: string; generatedAt: string; isDeleted: boolean; deletedAt: string | null; deletedBy: string | null;
    /** İmza altyapısından önce hazırlanan raporda null */ imza: BelgeImzasi | null;
}
export interface RaporSecenekleri { turler: { kod: string; ad: string; donem: 'DONEM' | 'YIL' | 'GUN'; aciklama: string }[]; yillar: number[] }

async function cagir<T>(yol: string, hata: string, method = 'GET', govde?: unknown): Promise<T> {
    const yanit = await istek(`${API_BASE_URL}/audit/raporlar${yol}`, { method, timeout: UZUN_ISLEM, ...(govde ? { body: JSON.stringify(govde) } : {}) });
    if (!yanit.ok) throw await parseApiError(yanit, hata);
    return yanit.json();
}

/** Teftişin dönem raporları ve bilgi notları */
export const raporlar = {
    liste: () => cagir<HazirRapor[]>('', 'Raporlar yüklenemedi.'),
    secenekler: () => cagir<RaporSecenekleri>('/secenekler', 'Rapor türleri yüklenemedi.'),
    hazirla: (govde: { tur: string; donem?: string; ozet?: string }) => cagir('', 'Rapor hazırlanamadı.', 'POST', govde),
    bilgiNotu: (govde: { konu: string; ilgi?: string; aciklama: string; sonuc: string }) => cagir('/bilgi-notu', 'Bilgi notu hazırlanamadı.', 'POST', govde),
    sil: (id: string) => cagir(`/${id}`, 'Rapor silinemedi.', 'DELETE'),
    geriYukle: (id: string) => cagir(`/${id}/geri-yukle`, 'Rapor geri yüklenemedi.', 'POST'),
};
