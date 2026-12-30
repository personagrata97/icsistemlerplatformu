import type { AksiyonGirdisi } from './aksiyon';
import type { SureUzatmaTalebi } from '@/components/audit/modals/ExtensionModal';
import { formVerisi } from './cagir';
import { dosyaIndir } from './dosya-indir';
import { API_BASE_URL } from './config';
import { istek, type IstekAyari } from './http';
import { parseApiError } from './error-utils';

export type Kaynak = 'TEFTIS' | 'KONTROL' | 'RISK';
export type Asama = 'YANIT_BEKLIYOR' | 'AKSIYONDA' | 'INCELEMEDE' | 'KAPANDI';
export const GORUS_ADI = { KATILIYOR: 'Katılıyor', KISMEN_KATILIYOR: 'Kısmen katılıyor', KATILMIYOR: 'Katılmıyor' } as const;
export type Gorus = keyof typeof GORUS_ADI;
/** Limit aşımı bir ölçümdür; birime ölçülen değerin doğru olup olmadığı sorulur. */
export const OLCUM_GORUSU: Record<Gorus, string> = { ...GORUS_ADI, KATILIYOR: 'Ölçülen değer doğru', KATILMIYOR: 'Ölçülen değer hatalı' };
export interface KatilmamaNoktasi { nokta: string; gerekce: string }

export interface PortalKaydi {
    kaynak: Kaynak;
    id: string;
    birim: string;
    kod: string | null;
    baslik: string;
    seviye: string;
    asama: Asama;
    tebligTarihi: string | null;
    sonTarih: string | null;
    gecikti: boolean;
    /** Sonucu beklenen risk kabulü talebi */
    riskKabulu?: { id: string; durum: 'GORUSTE' | 'IADEDE' | 'ONAYDA' } | null;
}

/** Birimde yapılan ve birimin haberdar edildiği denetim */
export interface PortalDenetimi {
    id: string; no: string | null; ad: string; birimler: string[]; kapsam: string | null; donem: string | null; durum: string; baslangic: string | null; bitis: string | null;
    ekip: { ad: string; unvan: string | null; gorev: string }[]; gozetim: string | null; bulgular: PortalKaydi[];
}

export interface PortalDetayi extends PortalKaydi {
    denetim: string | null;
    /** Aksiyonlara verilebilecek en geç tarih */
    enGecTermin: string | null;
    iadeGerekcesi: string | null;
    bolumler: { baslik: string; metin: string }[];
    yanit: { gorus: string; gorusKodu: Gorus; aciklama: string; noktalar: KatilmamaNoktasi[]; degerlendirme: string | null; tarih: string | null } | null;
    /** Kısmen katılan birimin seçebileceği noktalar */
    katilmamaNoktalari: { kod: string; ad: string }[];
    /** Birim tespite itiraz edemiyorsa nedeni */
    itirazEngeli?: string | null;
    aksiyonlar: { id: string | null; tanim: string; termin: string | null; sorumlu: string | null; durum: string | null }[];
    kanitlar: { id: string; ad: string; aciklama: string | null; tarih: string; durum: 'BEKLIYOR' | 'KABUL' | 'RED'; redGerekcesi: string | null; indirilebilir: boolean; aksiyon?: string | null }[];
    sureUzatmalar: { id: string; yeniTarih: string; gerekce: string; durum: string; not: string | null; ustOnaylayan: string | null; tarih: string; isteyenId: string }[];
    yazismalar: { id: string; gonderen: string; mesaj: string; tarih: string }[];
    islemler: { yanitla: boolean; aksiyonEkle: boolean; kanitYukle: boolean; tamamla: boolean; sureUzat: boolean; riskKabulu?: boolean };
    kabulSonucu?: { id: string; durum: string; sonucNotu: string | null; /** Birim bu sonuçtan sonra yanıt vermedi */ yeni: boolean } | null;
    /** Kayıt, risk kabulü sona erdiği için yeniden açıldı */
    kabulSonaErdi?: boolean;
}

export const KAYNAK_ADI: Record<Kaynak, string> = { TEFTIS: 'Denetim Bulgusu', KONTROL: 'Kontrol Eksikliği', RISK: 'Risk Uyarısı' };
export const ASAMA: Record<Asama, { ad: string; renk: 'danger' | 'warning' | 'info' | 'success' }> = {
    YANIT_BEKLIYOR: { ad: 'Yanıt Bekliyor', renk: 'warning' },
    AKSIYONDA: { ad: 'Aksiyon Sürüyor', renk: 'info' },
    INCELEMEDE: { ad: 'İnceleniyor', renk: 'info' },
    KAPANDI: { ad: 'Kapandı', renk: 'success' },
};

async function iste(yol: string, ayar?: IstekAyari): Promise<Response> {
    const res = await istek(`${API_BASE_URL}/portal/${yol}`, ayar);
    if (!res.ok) throw await parseApiError(res, 'İşlem tamamlanamadı.');
    return res;
}
const gonder = async (yol: string, govde: object): Promise<PortalDetayi> => (await iste(yol, { method: 'POST', body: JSON.stringify(govde) })).json();
const kayitYolu = (kaynak: Kaynak, id: string) => `items/${kaynak}/${encodeURIComponent(id)}`;

/** Birimin doldurduğu öz değerlendirme */
export interface PortalDegerlendirme { id: string; birim: string; donem: string; sonTarih: string | null; status: 'BIRIMDE' | 'YANITLANDI' | 'ONAYLANDI'; returnReason: string | null; respondedAt: string | null; kontrol: number }
export interface PortalDegerlendirmeSatiri { id: string; rating: string | null; justification: string | null; likelihood: number | null; impact: number | null; control: { code: string; title: string; description: string | null; riskTitle: string | null } }
export interface PortalDegerlendirmeDetayi extends Omit<PortalDegerlendirme, 'kontrol'> { respondedBy: string | null; items: PortalDegerlendirmeSatiri[] }

export const portalApi = {
    denetimler: async (): Promise<PortalDenetimi[]> => (await iste('audits')).json(),
    degerlendirmeler: async (): Promise<PortalDegerlendirme[]> => (await iste('assessments')).json(),
    degerlendirme: async (id: string): Promise<PortalDegerlendirmeDetayi> => (await iste(`assessments/${encodeURIComponent(id)}`)).json(),
    degerlendirmeKaydet: async (id: string, satirlar: Omit<PortalDegerlendirmeSatiri, 'control'>[], gonder: boolean): Promise<PortalDegerlendirmeDetayi> =>
        (await iste(`assessments/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ satirlar, gonder }) })).json(),
    list: async (): Promise<PortalKaydi[]> => (await iste('items')).json(),
    detail: async (kaynak: Kaynak, id: string): Promise<PortalDetayi> => (await iste(kayitYolu(kaynak, id))).json(),
    respond: (kaynak: Kaynak, id: string, govde: { gorus: Gorus; aciklama?: string; noktalar?: KatilmamaNoktasi[]; aksiyonlar?: AksiyonGirdisi[] }) => gonder(`${kayitYolu(kaynak, id)}/response`, govde),
    addAction: (kaynak: Kaynak, id: string, govde: AksiyonGirdisi) => gonder(`${kayitYolu(kaynak, id)}/actions`, govde),
    complete: (id: string, aciklama: string) => gonder(`findings/${encodeURIComponent(id)}/complete`, { aciklama }),
    requestExtension: async (id: string, { yeniTarih, gerekce, ustOnaylayan, belge }: SureUzatmaTalebi): Promise<PortalDetayi> =>
        (await iste(`findings/${encodeURIComponent(id)}/extension`, { method: 'POST', body: formVerisi({ yeniTarih, gerekce, ustOnaylayan }, belge) })).json(),
    withdrawExtension: (id: string, talepId: string) => gonder(`findings/${encodeURIComponent(id)}/extension/${encodeURIComponent(talepId)}/geri-cek`, {}),
    async addEvidence(kaynak: Kaynak, id: string, dosya: File, aciklama: string, aksiyonId?: string): Promise<PortalDetayi> {
        const form = new FormData();
        form.append('file', dosya);
        if (aciklama) form.append('aciklama', aciklama);
        if (aksiyonId) form.append('aksiyonId', aksiyonId);
        return (await iste(`${kayitYolu(kaynak, id)}/evidence`, { method: 'POST', body: form })).json();
    },
    async downloadEvidence(kaynak: Kaynak, id: string, kanitId: string, ad: string): Promise<void> {
        const blob = await (await iste(`${kayitYolu(kaynak, id)}/evidence/${encodeURIComponent(kanitId)}`)).blob();
        dosyaIndir(blob, ad);
    },
};
