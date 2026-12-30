import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek, UZUN_ISLEM } from './http';

export interface DenetimEpostasi { id: string; konu: string; gonderen: string; alicilar: string; tarih: string | null; ekSayisi: number; created_at: string; ekleyen: { id: string; displayName: string } }
/** Kanıt eklenebilecek yerler; denetimde görevli olmayana boş gelir */
export interface KanitYerleri { bulgular: { id: string; code: string | null; title: string }[]; adimlar: { id: string; title: string; program: string }[] }
export interface KanitHedefi { bulguId?: string; adimId?: string; aciklama?: string }
export interface EpostaAyrintisi extends KanitYerleri {
    id: string; konu: string; gonderen: string; alicilar: string; tarih: string | null; ekleyen: string; eklenme: string; metin: string;
    ekler: { ad: string; boyut: number }[]; icIletiler: { konu: string; gonderen: string; tarih: string | null; metin: string }[];
    silinebilir: boolean;
}
export interface DenetimKlasoru { id: string; ad: string; adres: string; aciklama: string | null; created_at: string; ekleyen: { id: string; displayName: string } }
export interface KlasorListesi { duzenlenebilir: boolean; /** Kurumun tanımlı ortak klasörleri */ kokler: string[]; items: DenetimKlasoru[] }
export type KlasorBilgisi = { ad: string; adres: string; aciklama: string };

const E = (denetimId: string, ek = '') => `audit/${denetimId}/epostalar${ek}`, K = (denetimId: string, ek = '') => `audit/${denetimId}/klasorler${ek}`;
const indir = async (yol: string, ad: string) => {
    const yanit = await istek(`${API_BASE_URL}/${yol}`, { timeout: UZUN_ISLEM });
    if (!yanit.ok) throw await parseApiError(yanit, 'Dosya indirilemedi.');
    await yanitiIndir(yanit, ad);
};

export const epostaApi = {
    liste: (denetimId: string) => cagir<DenetimEpostasi[]>(E(denetimId), 'E-postalar okunamadı.'),
    ekle: (denetimId: string, dosya: File) => cagir<{ id: string }>(E(denetimId), 'E-posta eklenemedi.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
    ayrinti: (denetimId: string, id: string) => cagir<EpostaAyrintisi>(E(denetimId, `/${id}`), 'E-posta açılamadı.'),
    dosya: (denetimId: string, id: string, ad: string) => indir(E(denetimId, `/${id}/dosya`), ad),
    ek: (denetimId: string, id: string, sira: number, ad: string) => indir(E(denetimId, `/${id}/ekler/${sira}`), ad),
    kanitYap: (denetimId: string, id: string, b: KanitHedefi & { ek?: number }) => cagir(E(denetimId, `/${id}/kanit`), 'Kanıt eklenemedi.', 'POST', b),
    sil: (denetimId: string, id: string, gerekce: string) => cagir(E(denetimId, `/${id}`), 'E-posta silinemedi.', 'DELETE', { gerekce }),
};
export const klasorApi = {
    liste: (denetimId: string) => cagir<KlasorListesi>(K(denetimId), 'Klasör bağlantıları okunamadı.'),
    kaydet: (denetimId: string, id: string | undefined, b: KlasorBilgisi) => cagir(K(denetimId, id && `/${id}`), 'Klasör bağlantısı kaydedilemedi.', id ? 'PUT' : 'POST', b),
    sil: (denetimId: string, id: string) => cagir(K(denetimId, `/${id}`), 'Klasör bağlantısı silinemedi.', 'DELETE'),
};
