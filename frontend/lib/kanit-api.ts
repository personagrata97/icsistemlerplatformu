import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek } from './http';

/** Bütün modüllerin ortak kanıt kaydı */
export interface Kanit {
    id: string;
    ad: string;
    aciklama: string | null;
    kanitTuru: string;
    kaynagi: string | null;
    eldeEdilmeYontemi: string | null;
    dosyaId: string | null;
    yukleyenId: string;
    /** Rolü yetmese de kayıttaki görevi (denetimin gözetim sorumlusu) nedeniyle karar verebilir */
    kararVerebilir?: boolean;
    yukleyen?: { displayName: string };
    dogrulandiMi: boolean;
    dogrulayan?: { displayName: string } | null;
    dogrulamaTarihi: string | null;
    gecersizMi: boolean;
    gecersizlikGerekcesi: string | null;
    createdAt: string;
    /** Aksiyon belgesiyse bağlı olduğu aksiyon */
    aksiyon?: string;
}

/** Kanıt olarak yüklenebilen dosyalar; backend/src/common/kanit/kanit.service.ts ile aynı tutulur. */
export const KANIT_DOSYALARI = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.zip,.msg,.eml';

/** Kanıt eklenirken girilen bilgiler */
export interface KanitBilgisi {
    ad?: string;
    aciklama?: string;
    kanitTuru?: string;
    eldeEdilmeYontemi?: string;
    kaynagi?: string;
}

const cagir = async (yol: string, ayar: Parameters<typeof istek>[1], hata: string) => {
    const res = await istek(`${API_BASE_URL}/kanit/${yol}`, ayar);
    if (!res.ok) throw await parseApiError(res, hata);
    return res;
};

export const kanitApi = {
    oku: async (id: string) => (await cagir(`${id}/file`, {}, 'Dosya açılamadı.')).blob(),
    indir: async (id: string, ad: string) => yanitiIndir(await cagir(`${id}/file`, {}, 'Dosya indirilemedi.'), ad),
    dogrula: (id: string) => cagir(`${id}/verify`, { method: 'POST' }, 'Kanıt doğrulanamadı.'),
    gecersizKil: (id: string, gerekce: string) => cagir(`${id}/invalidate`, { method: 'POST', body: JSON.stringify({ gerekce }) }, 'Kanıt geçersiz sayılamadı.'),
    sil: (id: string) => cagir(id, { method: 'DELETE' }, 'Kanıt silinemedi.'),
};

export function kanitFormu(dosya: File, bilgi: KanitBilgisi): FormData {
    const form = new FormData();
    form.append('file', dosya);
    for (const [ad, deger] of Object.entries(bilgi)) if (deger) form.append(ad, deger);
    return form;
}
