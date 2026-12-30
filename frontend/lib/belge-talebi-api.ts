import { cagir } from './cagir';
import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek, UZUN_ISLEM } from './http';
import type { YanitBirimi } from './risk-uyari';
import type { KanitHedefi, KanitYerleri } from './yazisma-api';

/** Durumlar ve nedenler backend/src/audit/yazisma/belge-talebi.ts ile aynı tutulur. */
export const BELGE_TALEBI = {
    BEKLENIYOR: 'Belge Bekleniyor',
    INCELENIYOR: 'İnceleniyor',
    ALINDI: 'Belge Alındı',
    ALINAMADI: 'Belge Alınamadı',
    GERI_CEKILDI: 'Geri Çekildi',
} as const;
export const ACIK_TALEP: string[] = [BELGE_TALEBI.BEKLENIYOR, BELGE_TALEBI.INCELENIYOR];
export const VERILMEME_NEDENI: Record<string, string> = {
    YOK: 'Birimimizde böyle bir belge hazırlanmıyor',
    BASKA_BIRIM: 'Belge başka bir birimde',
    BULUNAMADI: 'Belge hazırlanmış ama bulunamıyor',
    DIGER: 'Diğer',
};
export const EN_COK_DOSYA = 10;

export interface TalepDosyasi { id: string; ad: string; tarih: string; yukleyen: string }
interface Ortak {
    id: string; birim: string; ad: string; aciklama: string | null; sonTarih: string; durum: string; gecikti: boolean; isteyen: string; gonderen: string | null;
    gonderimTarihi: string | null; gonderimNotu: string | null; verilmemeNedeni: string | null; iadeGerekcesi: string | null; dosyalar: TalepDosyasi[];
}
export interface BelgeTalebi extends Ortak { created_at: string; yalnizKisi: boolean; kisi: string | null; iadeTarihi: string | null; kararVeren: string | null; kararTarihi: string | null; kararNotu: string | null }
/** Birimin gördüğü talep. Denetim gizliyse adı gelmez. */
export interface BirimTalebi extends Ortak { istenme: string; denetim: string | null; isteyenEposta: string | null; yanitlanir: boolean }
export interface TalepSecenekleri extends KanitYerleri { gizli: boolean; birim: string | null; birimler: YanitBirimi[] }
export interface IstenenBelge { ad: string; aciklama: string }

const D = (denetimId: string, ek = '') => `audit/${denetimId}/belge-talepleri${ek}`, P = (ek = '') => `portal/belge-talepleri${ek}`;
const dosya = async (id: string, dosyaId: string) => {
    const yanit = await istek(`${API_BASE_URL}/${P(`/${id}/dosyalar/${dosyaId}`)}`, { timeout: UZUN_ISLEM });
    if (!yanit.ok) throw await parseApiError(yanit, 'Dosya açılamadı.');
    return yanit;
};

export const belgeTalebiApi = {
    liste: (denetimId: string) => cagir<{ duzenlenebilir: boolean; items: BelgeTalebi[] }>(D(denetimId), 'Belge talepleri okunamadı.'),
    secenekler: (denetimId: string) => cagir<TalepSecenekleri>(D(denetimId, '/secenekler'), 'Birimler okunamadı.'),
    iste: (denetimId: string, b: { birim: string; kisiId: string | null; sonTarih: string; belgeler: IstenenBelge[] }) => cagir(D(denetimId), 'Belge istenemedi.', 'POST', b),
    duzenle: (denetimId: string, id: string, b: IstenenBelge & { sonTarih: string }) => cagir(D(denetimId, `/${id}`), 'Talep değiştirilemedi.', 'PUT', b),
    kabul: (denetimId: string, id: string, not: string) => cagir(D(denetimId, `/${id}/kabul`), 'Talep sonuçlandırılamadı.', 'POST', { not }),
    iade: (denetimId: string, id: string, b: { gerekce: string; sonTarih: string }) => cagir(D(denetimId, `/${id}/iade`), 'Talep iade edilemedi.', 'POST', b),
    geriCek: (denetimId: string, id: string, gerekce: string) => cagir(D(denetimId, `/${id}/geri-cek`), 'Talep geri çekilemedi.', 'POST', { gerekce }),
    kanitYap: (denetimId: string, id: string, b: KanitHedefi & { dosyaId: string }) => cagir(D(denetimId, `/${id}/kanit`), 'Kanıt eklenemedi.', 'POST', b),
};
export const birimTalebiApi = {
    liste: () => cagir<BirimTalebi[]>(P(), 'Belge talepleri okunamadı.'),
    gonder: (id: string, dosyalar: File[], aciklama: string) => {
        const form = new FormData();
        dosyalar.forEach(d => form.append('dosyalar', d));
        if (aciklama) form.append('aciklama', aciklama);
        return cagir(P(`/${id}/dosyalar`), 'Belge gönderilemedi.', 'POST', form, UZUN_ISLEM);
    },
    verilemiyor: (id: string, neden: string, aciklama: string) => cagir(P(`/${id}/verilemiyor`), 'Yanıt gönderilemedi.', 'POST', { neden, aciklama }),
    oku: async (id: string, d: TalepDosyasi) => (await dosya(id, d.id)).blob(),
    indir: async (id: string, d: TalepDosyasi) => yanitiIndir(await dosya(id, d.id), d.ad),
};
