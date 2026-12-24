import { API_BASE_URL } from './config';
import { istek, type IstekAyari } from './http';
import { parseApiError } from './error-utils';
import { formatDate } from './format-utils';
import type { AkisIslemi } from '@/components/ui/AkisIslemleri';

/** backend/src/audit/plan/plan-akisi.ts ile aynı tutulur. */
export const PLAN = { TASLAK: 'Taslak', ONAYDA: 'Onay Bekliyor', ONAYLANDI: 'Onaylandı', KALKTI: 'Yürürlükten Kalktı' } as const;
export const PLAN_TURU = { YILLIK: 'Yıllık', COK_YILLIK: 'Çok Yıllık' } as const;

export type PlanIslemi = 'SIL' | 'ONAYA_GONDER' | 'GERI_CEK' | 'IADE_ET' | 'ONAYLA' | 'REVIZYON';

export interface PlanOzeti {
    id: string;
    kind: string;
    startYear: number;
    endYear: number;
    versionNo: number;
    status: string;
    title: string;
    description: string | null;
    revisionReason: string | null;
    returnReason: string | null;
    decisionNo: string | null;
    decisionDate: string | null;
    submittedAt: string | null;
    approvedAt: string | null;
    created_at: string;
    updated_at: string;
    hazirlayan: string | null;
    onaylayan: string | null;
}
export interface Gerceklesme { planlanan: number; tamamlanan: number; acilan: number; oran: number | null }
export type PlanListesi = Array<PlanOzeti & Gerceklesme & { toplamGun: number }>;

export interface PlandakiDenetim { id?: string; auditCode?: string | null; title?: string; status: string; plannedStartDate: string | null; plannedEndDate: string | null }
export interface PlanSatiri {
    id: string;
    lineKey: string;
    auditableUnitId: string;
    unitName: string;
    riskLevel: string | null;
    title: string;
    auditType: string;
    year: number;
    startDate: string | null;
    endDate: string | null;
    plannedDays: number;
    rationale: string | null;
    /** Açılmadıysa null; kullanıcının açamayacağı denetimin yalnızca durumu gelir */
    audit: PlandakiDenetim | null;
}
export interface PlanDisiDenetim extends PlandakiDenetim { id: string; title: string; type: string; department: string | null; auditableUnitId: string | null }

export interface PlanAkisi { islemler: AkisIslemi<PlanIslemi, 'ONAY'>[] }
export interface PlanDetayi extends PlanOzeti, PlanAkisi {
    gonderen: string | null;
    belge: { ad: string } | null;
    surumler: Array<Pick<PlanOzeti, 'id' | 'versionNo' | 'status' | 'revisionReason' | 'approvedAt' | 'decisionNo' | 'decisionDate'>>;
    dayanak: Pick<PlanOzeti, 'id' | 'title' | 'versionNo'> | null;
    kapasite: { kisi: number; izin: number; gun: number } | null;
    gerceklesme: Gerceklesme;
    satirlar: PlanSatiri[];
    planDisi: PlanDisiDenetim[];
    duzenlenebilir: boolean;
    belgeYuklenebilir: boolean;
    denetimAcilabilir: boolean;
}
export interface PlanOnerisi {
    id: string;
    name: string;
    type: string;
    riskLevel: string;
    riskScore: number | null;
    lastAuditDate: string | null;
    onerilenGun: number | null;
    planda: boolean;
    nedenler: string[];
}
export type PlanAlani = 'title' | 'unitName' | 'auditType' | 'year' | 'startDate' | 'endDate' | 'plannedDays';
export interface PlanKarsilastirmasi {
    oncekiSurum: number;
    eklenen: PlanSatiri[];
    cikarilan: PlanSatiri[];
    degisen: Array<{ onceki: PlanSatiri; yeni: PlanSatiri; alanlar: PlanAlani[] }>;
}

const ALAN_ADI: Record<PlanAlani, string> = {
    title: 'Başlık', unitName: 'Birim', auditType: 'Tür', year: 'Yıl', startDate: 'Başlangıç', endDate: 'Bitiş', plannedDays: 'Planlanan gün',
};
const alanDegeri = (s: PlanSatiri, a: PlanAlani) => (a === 'startDate' || a === 'endDate' ? formatDate(s[a]) : String(s[a] ?? '-'));
export interface PlanFarki { id: string; tur: 'Eklendi' | 'Çıkarıldı' | 'Değişti'; satir: PlanSatiri; ayrinti: string[] }

/** İki sürüm arasındaki farkların ekranda ve plan belgesinde yazılan hali */
export const planFarklari = (k: PlanKarsilastirmasi | null): PlanFarki[] => (k ? [
    ...k.eklenen.map(s => ({ id: s.id, tur: 'Eklendi' as const, satir: s, ayrinti: [] })),
    ...k.cikarilan.map(s => ({ id: s.id, tur: 'Çıkarıldı' as const, satir: s, ayrinti: [] })),
    ...k.degisen.map(d => ({ id: d.yeni.id, tur: 'Değişti' as const, satir: d.yeni, ayrinti: d.alanlar.map(a => `${ALAN_ADI[a]}: ${alanDegeri(d.onceki, a)} yerine ${alanDegeri(d.yeni, a)}`) })),
] : []);

export type PlanSatiriGirdisi = Partial<Pick<PlanSatiri, 'auditableUnitId' | 'title' | 'auditType' | 'year' | 'startDate' | 'endDate' | 'plannedDays'>>
    & { rationale?: string; auditId?: string };

async function iste(yol = '', ayar?: IstekAyari): Promise<Response> {
    const res = await istek(`${API_BASE_URL}/audit/plans${yol}`, ayar);
    if (!res.ok) throw await parseApiError(res, 'İşlem tamamlanamadı.');
    return res;
}
const gonder = (method: string, govde: unknown): IstekAyari => ({ method, body: JSON.stringify(govde) });
const json = async <T>(is: Promise<Response>): Promise<T> => {
    const metin = await (await is).text();
    return (metin ? JSON.parse(metin) : null) as T;
};

export const planApi = {
    liste: () => json<PlanListesi>(iste()),
    getir: (id: string) => json<PlanDetayi>(iste(`/${id}`)),
    olustur: (veri: { kind: string; startYear: number; endYear: number; description?: string }) => json<{ id: string }>(iste('', gonder('POST', veri))),
    guncelle: (id: string, veri: { description: string }) => iste(`/${id}`, gonder('PUT', veri)),
    oneriler: (id: string) => json<PlanOnerisi[]>(iste(`/${id}/suggestions`)),
    karsilastir: (id: string) => json<PlanKarsilastirmasi | null>(iste(`/${id}/comparison`)),
    satirEkle: (id: string, satirlar: PlanSatiriGirdisi[]) => iste(`/${id}/items`, gonder('POST', { satirlar })),
    satirGuncelle: (id: string, satirId: string, veri: PlanSatiriGirdisi) => iste(`/${id}/items/${satirId}`, gonder('PUT', veri)),
    satirCikar: (id: string, satirId: string) => iste(`/${id}/items/${satirId}`, { method: 'DELETE' }),
    islem: (id: string, veri: { islem: PlanIslemi; not?: string; kararNo?: string; kararTarihi?: string }) =>
        json<{ planId: string | null }>(iste(`/${id}/workflow`, gonder('POST', veri))),
    belgeYukle: (id: string, dosya: File) => {
        const form = new FormData();
        form.append('file', dosya);
        return iste(`/${id}/document`, { method: 'POST', body: form });
    },
    belge: async (id: string) => (await iste(`/${id}/document`)).blob(),
};

/** Satırın dönemi: yıllık planda tarih aralığı, çok yıllık planda yıl */
export const satirDonemi = (kind: string, s: Pick<PlanSatiri, 'year' | 'startDate' | 'endDate'>) =>
    kind === PLAN_TURU.COK_YILLIK ? String(s.year) : s.startDate && s.endDate ? `${formatDate(s.startDate)} - ${formatDate(s.endDate)}` : '-';
