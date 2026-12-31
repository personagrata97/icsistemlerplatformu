import { cagir, dosyaFormu } from './cagir';
import { API_BASE_URL } from './config';
import { yanitiIndir } from './dosya-indir';
import { parseApiError } from './error-utils';
import { istek, sorguMetni } from './http';

/** backend/src/documents/bilgi-bankasi.ts ile aynı bölümler */
export type BilgiBankasiBolumu = 'MEVZUAT' | 'DIGER_BIRIMLER' | 'TEFTIS_KURULU' | 'TEMPLATES' | 'IC_KONTROL' | 'IC_KONTROL_SABLON' | 'RISK_YONETIMI' | 'RISK_SABLON' | 'MASAK_UYUM' | 'MASAK_SABLON';
/** Modülün Bilgi Bankası'ndaki kendi bölümü ve şablonları */
export const MODUL_BOLUMLERI = {
    audit: ['TEFTIS_KURULU', 'TEMPLATES'], control: ['IC_KONTROL', 'IC_KONTROL_SABLON'], risk: ['RISK_YONETIMI', 'RISK_SABLON'], sanction: ['MASAK_UYUM', 'MASAK_SABLON'],
} as const satisfies Record<string, readonly [BilgiBankasiBolumu, BilgiBankasiBolumu]>;
export interface Dokuman { id: string; ad: string; dosyaAdi: string; boyut: number; yukleyen: string; yuklenme: string; surum: number }
export interface DokumanSurumu { surum: number; dosyaAdi: string; boyut: number; yukleyen: string; yuklenme: string; not: string | null }
export const DOKUMAN_DOSYALARI = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.zip';

const dosya = async (id: string, secim: { surum?: number; ac?: '1' }) => {
    const res = await istek(`${API_BASE_URL}/documents/${id}/dosya?${sorguMetni(secim)}`);
    if (!res.ok) throw await parseApiError(res, 'Belge açılamadı.');
    return res;
};
const form = (d: File, alanlar: Record<string, string>) => { const f = dosyaFormu(d); for (const [ad, deger] of Object.entries(alanlar)) f.append(ad, deger); return f; };

export const bilgiBankasi = {
    liste: (bolum: BilgiBankasiBolumu) => cagir<{ yonetir: boolean; belgeler: Dokuman[] }>(`documents?bolum=${bolum}`, 'Belgeler okunamadı.'),
    surumler: (id: string) => cagir<DokumanSurumu[]>(`documents/${id}/surumler`, 'Sürümler okunamadı.'),
    ekle: (bolum: BilgiBankasiBolumu, d: File, ad: string) => cagir('documents', 'Belge yüklenemedi.', 'POST', form(d, { bolum, ad })),
    adiniDegistir: (id: string, ad: string) => cagir(`documents/${id}`, 'Belge kaydedilemedi.', 'PATCH', { ad }),
    yeniSurum: (id: string, d: File, not: string) => cagir(`documents/${id}/surumler`, 'Yeni sürüm yüklenemedi.', 'POST', form(d, { not })),
    sil: (id: string, gerekce: string) => cagir(`documents/${id}`, 'Belge silinemedi.', 'DELETE', { gerekce }),
    icerik: async (id: string, surum?: number) => (await dosya(id, { surum, ac: '1' })).blob(),
    indir: async (id: string, ad: string, surum?: number) => yanitiIndir(await dosya(id, { surum }), ad),
};
