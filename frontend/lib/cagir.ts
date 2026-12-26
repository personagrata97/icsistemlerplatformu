import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';

/** JSON ya da dosya gönderip JSON yanıt okuyan ortak çağrı. */
export async function cagir<T = unknown>(yol: string, hata: string, method = 'GET', govde?: object, timeout?: number): Promise<T> {
    const res = await istek(`${API_BASE_URL}/${yol}`, { method, timeout, ...(govde && { body: govde instanceof FormData ? govde : JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, hata);
    // Yalnızca işlem yapan uçlar boş yanıt döner; bu hata değildir.
    const govdeMetni = await res.text();
    return (govdeMetni ? JSON.parse(govdeMetni) : undefined) as T;
}

/** Alanları ve varsa dosyayı tek istekte gönderir; boş alanlar gönderilmez. */
export function formVerisi(alanlar: Record<string, string | undefined>, dosya?: File): FormData {
    const form = new FormData();
    for (const [ad, deger] of Object.entries(alanlar)) if (deger) form.append(ad, deger);
    if (dosya) form.append('file', dosya);
    return form;
}

export const dosyaFormu = (dosya: File) => {
    const form = new FormData();
    form.append('file', dosya);
    return form;
};
