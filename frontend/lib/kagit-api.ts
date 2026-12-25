import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { dosyaAc, yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek } from './http';

/** backend/src/audit/kagit/kagit-akisi.ts ile aynı işlemler */
export type KagitIslemi = 'YENI_SURUM' | 'DUZENLEMEYE_AL' | 'DUZENLEMEYI_BIRAK' | 'GOZDEN_GECIR' | 'ONAYLA' | 'REVIZYON_ISTE' | 'SIL';
export interface Kagit {
    id: string; baslik: string; aciklama: string | null; tur: string; ekTuru: string | null; durum: string | null; surum: number; boyut: number | null;
    hazirlayan: string | null; hazirlanma: string; gozdenGeciren: string | null; gozdenGecirme: string | null; onaylayan: string | null; onay: string | null;
    duzenleyen: string | null; orneklem: string | null;
    notlar: { id: string; metin: string; yazan: string; tarih: string }[];
    surumler: { surum: number; yukleyen: string | null; tarih: string; not: string | null }[];
    islemler: AkisIslemi<KagitIslemi>[];
}
export interface KagitListesiYaniti { eklenebilir: boolean; imzaliRaporEklenebilir: boolean; kagitlar: Kagit[] }
export interface Sablon { id: string; ad: string; aciklama: string | null; tur: string; degisebilir: boolean }

export const IMZALI_RAPOR = 'Nihai Rapor';
/** Rapor ekinin türü; imzalı rapor kendi düğmesiyle yüklenir */
export const EK_TURLERI = ['Açılış Tutanağı', 'Kapanış Tutanağı', 'Rapor Eki'];
export const ekTuruAdi = (tur: string | null) => (tur === IMZALI_RAPOR ? 'İmzalı Rapor' : tur === 'Rapor Eki' ? 'Diğer' : tur ?? '-');
export const KAGIT_DOSYALARI = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.zip';
/** Tarayıcının indirmeden gösterebildiği dosyalar */
export const acilabilir = (k: Pick<Kagit, 'tur'>) => ['PDF', 'Resim'].includes(k.tur);

const form = (dosya: File | null, alanlar: Record<string, string | undefined>) => {
    const f = dosya ? dosyaFormu(dosya) : new FormData();
    for (const [ad, deger] of Object.entries(alanlar)) if (deger?.trim()) f.append(ad, deger.trim());
    return f;
};
const dosya = async (yol: string) => {
    const res = await istek(`${API_BASE_URL}/audit/${yol}`);
    if (!res.ok) throw await parseApiError(res, 'Dosya açılamadı.');
    return res;
};

export const kagitApi = {
    liste: (denetimId: string, ek = false) => cagir<KagitListesiYaniti>(`audit/workpapers/${denetimId}${ek ? '?ek=1' : ''}`, 'Çalışma kâğıtları yüklenemedi.'),
    ekle: (denetimId: string, d: File, alanlar: { baslik?: string; aciklama?: string; ekTuru?: string }) => cagir<{ id: string }>(`audit/workpapers/${denetimId}`, 'Dosya yüklenemedi.', 'POST', form(d, alanlar)),
    sablondanEkle: (denetimId: string, sablonId: string, baslik: string) => cagir<{ id: string }>(`audit/workpapers/${denetimId}/sablon/${sablonId}`, 'Çalışma kâğıdı oluşturulamadı.', 'POST', { baslik }),
    yeniSurum: (id: string, d: File, not: string) => cagir(`audit/workpapers/${id}/dosya`, 'Yeni sürüm yüklenemedi.', 'PUT', form(d, { not })),
    islem: (id: string, islem: KagitIslemi, not?: string) => cagir(`audit/workpapers/${id}/islem`, 'İşlem yapılamadı.', 'POST', { islem, not }),
    ac: async (id: string) => dosyaAc(await (await dosya(`workpapers/${id}/dosya?ac=1`)).blob()),
    indir: async (id: string, ad: string, surum?: number) => yanitiIndir(await dosya(`workpapers/${id}/dosya${surum ? `?surum=${surum}` : ''}`), ad),
};
export const sablonApi = {
    liste: () => cagir<Sablon[]>('audit/kagit-sablonlari', 'Şablonlar yüklenemedi.'),
    kaydet: (id: string | null, d: File | null, alanlar: { ad: string; aciklama: string }) => cagir(`audit/kagit-sablonlari${id ? `/${id}` : ''}`, 'Şablon kaydedilemedi.', id ? 'PUT' : 'POST', form(d, alanlar)),
    sil: (id: string) => cagir(`audit/kagit-sablonlari/${id}`, 'Şablon silinemedi.', 'DELETE'),
    indir: async (s: Sablon) => yanitiIndir(await dosya(`kagit-sablonlari/${s.id}/dosya`), s.ad),
};
