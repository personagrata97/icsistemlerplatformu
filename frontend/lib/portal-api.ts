import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

export type Kaynak = 'TEFTIS' | 'KONTROL' | 'RISK';
export type Asama = 'YANIT_BEKLIYOR' | 'AKSIYONDA' | 'INCELEMEDE' | 'KAPANDI';
export type Gorus = 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR';

export interface PortalKaydi {
    kaynak: Kaynak;
    id: string;
    kod: string | null;
    baslik: string;
    seviye: string;
    asama: Asama;
    tebligTarihi: string | null;
    sonTarih: string | null;
    gecikti: boolean;
}

export interface PortalDetayi extends PortalKaydi {
    denetim: string | null;
    bolumler: { baslik: string; metin: string }[];
    yanit: { gorus: string; aciklama: string; tarih: string | null } | null;
    aksiyonlar: { id: string | null; tanim: string; termin: string | null; sorumlu: string | null; durum: string | null }[];
    kanitlar: { id: string; ad: string; aciklama: string | null; tarih: string; durum: 'BEKLIYOR' | 'KABUL' | 'RED'; redGerekcesi: string | null; indirilebilir: boolean; aksiyon?: string | null }[];
    sureUzatmalar: { id: string; yeniTarih: string; gerekce: string; durum: string; not: string | null; tarih: string }[];
    yazismalar: { id: string; gonderen: string; mesaj: string; tarih: string }[];
    islemler: { yanitla: boolean; aksiyonEkle: boolean; kanitYukle: boolean; tamamla: boolean; sureUzat: boolean };
}

export interface AksiyonGirdisi {
    tanim: string;
    termin: string;
    sorumlu?: string;
}

export const KAYNAK_ADI: Record<Kaynak, string> = { TEFTIS: 'Denetim Bulgusu', KONTROL: 'Kontrol Eksikliği', RISK: 'Risk Uyarısı' };
export const ASAMA: Record<Asama, { ad: string; renk: 'danger' | 'warning' | 'info' | 'success' }> = {
    YANIT_BEKLIYOR: { ad: 'Yanıt bekliyor', renk: 'danger' },
    AKSIYONDA: { ad: 'Aksiyon sürüyor', renk: 'warning' },
    INCELEMEDE: { ad: 'İnceleniyor', renk: 'info' },
    KAPANDI: { ad: 'Kapandı', renk: 'success' },
};

async function istek(yol: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(`${API_BASE_URL}/portal/${yol}`, {
        ...init,
        headers: {
            Authorization: `Bearer ${localStorage.getItem('access_token') ?? ''}`,
            ...(typeof init.body === 'string' && { 'Content-Type': 'application/json' }),
        },
    });
    if (!res.ok) throw await parseApiError(res, 'İşlem tamamlanamadı.');
    return res;
}
const gonder = async (yol: string, govde: object): Promise<PortalDetayi> => (await istek(yol, { method: 'POST', body: JSON.stringify(govde) })).json();
const kayitYolu = (kaynak: Kaynak, id: string) => `items/${kaynak}/${encodeURIComponent(id)}`;

export const portalApi = {
    list: async (): Promise<PortalKaydi[]> => (await istek('items')).json(),
    detail: async (kaynak: Kaynak, id: string): Promise<PortalDetayi> => (await istek(kayitYolu(kaynak, id))).json(),
    respond: (kaynak: Kaynak, id: string, govde: { gorus: Gorus; aciklama: string; aksiyonlar?: AksiyonGirdisi[] }) => gonder(`${kayitYolu(kaynak, id)}/response`, govde),
    addAction: (kaynak: Kaynak, id: string, govde: AksiyonGirdisi) => gonder(`${kayitYolu(kaynak, id)}/actions`, govde),
    complete: (id: string, aciklama: string) => gonder(`findings/${encodeURIComponent(id)}/complete`, { aciklama }),
    requestExtension: (id: string, govde: { yeniTarih: string; gerekce: string; gmyOnayi: boolean }) => gonder(`findings/${encodeURIComponent(id)}/extension`, govde),
    async addEvidence(kaynak: Kaynak, id: string, dosya: File, aciklama: string, aksiyonId?: string): Promise<PortalDetayi> {
        const form = new FormData();
        form.append('file', dosya);
        if (aciklama) form.append('aciklama', aciklama);
        if (aksiyonId) form.append('aksiyonId', aksiyonId);
        return (await istek(`${kayitYolu(kaynak, id)}/evidence`, { method: 'POST', body: form })).json();
    },
    async downloadEvidence(kaynak: Kaynak, id: string, kanitId: string, ad: string): Promise<void> {
        const blob = await (await istek(`${kayitYolu(kaynak, id)}/evidence/${encodeURIComponent(kanitId)}`)).blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = ad;
        a.click();
        URL.revokeObjectURL(url);
    },
};
