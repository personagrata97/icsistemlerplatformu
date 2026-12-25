import { cagir } from './cagir';
import { MODULLER, type ModulKodu } from './navigation';

/** backend/src/organization/sema.ts ile aynı tutulur. */
export const BIRIM_TURLERI = ['Kurul', 'Genel Müdürlük', 'Genel Müdür Yardımcılığı', 'Grup Başkanlığı', 'Direktörlük', 'Bölge Müdürlüğü', 'Müdürlük', 'Birim', 'Servis', 'Şube'];
export const YURUTULEN_MODULLER = ['audit', 'control', 'risk', 'sanction'] as const satisfies readonly ModulKodu[];
export const modulAdi = (m: string) => (m === 'genel' ? 'Bütün Birimler' : MODULLER[m as ModulKodu]?.ad ?? m);

export interface Birim { id: string; code: string; name: string; type: string; parentId: string | null; isActive: boolean; moduller: string[]; derinlik: number }
export interface BirimKisisi { id: string; ad: string; aktif: boolean }
export interface KayitSayisi { personel: number; surenIs: number; toplam: number }
export interface YonetilenBirim extends Birim { sorumlu: BirimKisisi | null; vekil: BirimKisisi | null; eposta: string | null; bilgiEpostalari: string[]; kayit: KayitSayisi }
export interface TanimsizBirim extends KayitSayisi { ad: string }
export interface Calisan { id: string; ad: string; unvan: string | null; birim: string | null }
export interface BirimGirdisi { name: string; code: string; type: string; parentId: string | null; moduller: string[]; sorumluId: string | null; vekilId: string | null; eposta: string; bilgiEpostalari: string[] }
export interface Kadro { id: string; name: string; module: string; cadre: number }
export interface KadroSatiri extends Kadro { isActive: boolean; kisi: number }
export type Yon = 'yukari' | 'asagi';

const O = 'organization';
export const organizationApi = {
    birimler: () => cagir<Birim[]>(`${O}/units`, 'Birimler okunamadı.'),
    yonetim: () => cagir<{ birimler: YonetilenBirim[]; tanimsiz: TanimsizBirim[] }>(`${O}/yonetim`, 'Organizasyon yapısı okunamadı.'),
    kisiler: () => cagir<Calisan[]>(`${O}/kisiler`, 'Çalışanlar okunamadı.'),
    kaydet: (id: string | null, g: BirimGirdisi) => cagir<{ id: string; degisenKayit?: number }>(id ? `${O}/${id}` : O, 'Birim kaydedilemedi.', id ? 'PUT' : 'POST', g),
    pasifeAl: (id: string, g: { gerekce: string; devirId: string | null }) => cagir(`${O}/${id}/pasif`, 'Birim pasife alınamadı.', 'POST', g),
    etkinlestir: (id: string) => cagir(`${O}/${id}/etkin`, 'Birim etkinleştirilemedi.', 'POST'),
    sirala: (id: string, yon: Yon) => cagir(`${O}/${id}/sira`, 'Sıra değiştirilemedi.', 'POST', { yon }),
    sil: (id: string) => cagir(`${O}/${id}`, 'Birim silinemedi.', 'DELETE'),
    bagla: (ad: string, birimId: string) => cagir<{ degisenKayit: number }>(`${O}/bagla`, 'Ad birime bağlanamadı.', 'POST', { ad, birimId }),
    ornek: () => cagir<{ eklenen: number }>(`${O}/ornek`, 'Örnek yapı eklenemedi.', 'POST'),
};
const U = `${O}/titles`;
export const kadroApi = {
    liste: (modul?: string) => cagir<Kadro[]>(`${U}${modul ? `?module=${modul}` : ''}`, 'Ünvanlar okunamadı.'),
    yonetim: () => cagir<{ kadro: KadroSatiri[]; tanimsiz: { ad: string; kisi: number }[] }>(`${U}/yonetim`, 'Ünvanlar okunamadı.'),
    kaydet: (id: string | null, g: { name: string; module: string }) => cagir<{ id: string; degisen?: number }>(id ? `${U}/${id}` : U, 'Ünvan kaydedilemedi.', id ? 'PUT' : 'POST', g),
    durum: (id: string, aktif: boolean) => cagir(`${U}/${id}/durum`, 'Ünvanın durumu değiştirilemedi.', 'POST', { aktif }),
    sirala: (id: string, yon: Yon) => cagir(`${U}/${id}/sira`, 'Kademe değiştirilemedi.', 'POST', { yon }),
    sil: (id: string) => cagir(`${U}/${id}`, 'Ünvan silinemedi.', 'DELETE'),
    bagla: (ad: string, kadroId: string) => cagir<{ degisen: number }>(`${U}/bagla`, 'Ünvan değiştirilemedi.', 'POST', { ad, kadroId }),
    ornek: () => cagir<{ eklenen: number }>(`${U}/ornek`, 'Örnek ünvanlar eklenemedi.', 'POST'),
};
