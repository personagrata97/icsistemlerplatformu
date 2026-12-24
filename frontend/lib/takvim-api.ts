import { API_BASE_URL } from './config';
import { istek, type IstekAyari } from './http';
import { parseApiError } from './error-utils';

export interface Tatil {
    id: string;
    /** YYYY-AA-GG */
    tarih: string;
    ad: string;
    tur: string;
    herYil: boolean;
    /** Seçilen yıldaki günü */
    gun: string;
    /** Diyanet takvimiyle karşılaştırılıp onaylanmamış, sistemin hesapladığı bayram günü */
    hesaplandi: boolean;
}
export type TatilGirdisi = Pick<Tatil, 'tarih' | 'ad' | 'tur' | 'herYil'> & { id?: string };

async function iste(yol: string, ayar?: IstekAyari): Promise<Response> {
    const res = await istek(`${API_BASE_URL}/takvim/${yol}`, ayar);
    if (!res.ok) throw await parseApiError(res, 'İşlem tamamlanamadı.');
    return res;
}

/** Resmî tatiller ve iş günü hesabı. Hesap yalnızca sunucuda yapılır; her ekranda aynı sonuç çıkar. */
export const takvimApi = {
    /** İlk ve son gün dahil iş günü sayısı */
    isGunu: async (ilk: string, son: string): Promise<number> =>
        (await (await iste(`is-gunu?${new URLSearchParams({ ilk, son })}`)).json()).isGunu,
    tatiller: async (yil: number): Promise<Tatil[]> => (await iste(`tatiller?yil=${yil}`)).json(),
    kaydet: ({ id, ...tatil }: TatilGirdisi) =>
        iste(id ? `tatiller/${id}` : 'tatiller', { method: id ? 'PUT' : 'POST', body: JSON.stringify(tatil) }),
    sil: (id: string) => iste(`tatiller/${id}`, { method: 'DELETE' }),
    onayla: (yil: number) => iste(`tatiller/onay/${yil}`, { method: 'POST' }),
};
