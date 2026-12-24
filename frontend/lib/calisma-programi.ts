import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import type { BulguKanitiBilgisi, Kanit } from './audit-api';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek, type IstekAyari } from './http';

/** backend/src/audit/program/program-akisi.ts ile aynı tutulur. */
export const PROGRAM = {
    TASLAK: 'Taslak',
    KONTROLDE: 'Kontrol Bekliyor',
    MUDURDE: 'Müdür Onayında',
    ONAYLANDI: 'Onaylandı',
    REVIZYON: 'Revizyon Gerekli',
} as const;
export const ADIM = {
    PLANLANDI: 'Planlandı',
    SURUYOR: 'Devam Ediyor',
    ONAYDA: 'Onay Bekliyor',
    ONAYLANDI: 'Onaylandı',
    REVIZYON: 'Revizyon',
} as const;
export const TEST_SONUCU = { BASARILI: 'Başarılı', KISMEN: 'Kısmen Başarılı', BASARISIZ: 'Başarısız', UYGULANAMADI: 'Uygulanamadı' } as const;
export const ETKINLIK = { ETKIN: 'Etkin', DEGIL: 'Etkin Değil', UYGULANAMAZ: 'Uygulanabilir Değil' } as const;

export type ProgramIslemi = 'SIL' | 'GOZETIME_GONDER' | 'MUDURE_GONDER' | 'GERI_CEK' | 'REVIZYON_ISTE' | 'GOZETIM_ONAY' | 'MUDUR_ONAY' | 'REVIZYONA_AL';
export type AdimIslemi = 'GERI_CEK' | 'ONAYA_GONDER' | 'REVIZYON_ISTE' | 'ONAYLA' | 'YENIDEN_AC';

interface Kisi { id: string; displayName: string | null; title: string | null }
export interface ProgramKontrolu {
    id: string;
    code: string | null;
    name: string;
    description: string | null;
    type: string | null;
    frequency: string | null;
    risk: { name: string; level: string; process: { name: string } };
}
export interface ProgramAdimi {
    id: string;
    sira: number;
    title: string;
    procedure: string | null;
    expectedEvidence: string | null;
    assigneeId: string | null;
    controlId: string | null;
    sampleId: string | null;
    sampleSize: number | null;
    designEffectiveness: string | null;
    operatingEffectiveness: string | null;
    testResult: string | null;
    conclusion: string | null;
    status: string;
    testDate: string | null;
    reviewedAt: string | null;
    returnReason: string | null;
    updated_at: string;
    assignee: Kisi | null;
    testedBy: Kisi | null;
    reviewer: Kisi | null;
    control: ProgramKontrolu | null;
    sample: { id: string; title: string; sampleSize: number; populationSize: number; deviationsFound: number | null; status: string } | null;
    findings: Array<{ id: string; code: string | null; title: string; status: string; risk: string }>;
    kanitSayisi: number;
    sonucGirilebilir: boolean;
    /** Sonuç şu anda girilemiyorsa nedeni */
    sonucEngeli: string | null;
    islemler: AkisIslemi<AdimIslemi>[];
}
export interface CalismaProgrami {
    id: string;
    sira: number;
    baslik: string;
    aciklama: string | null;
    sorumluId: string | null;
    planlananGun: number | null;
    onayDurumu: string;
    revisionNote: string | null;
    kontrolTarihi: string | null;
    onayTarihi: string | null;
    updatedAt: string;
    sorumlu: Kisi | null;
    kontrolEden: Kisi | null;
    onaylayan: Kisi | null;
    duzenlenebilir: boolean;
    islemler: AkisIslemi<ProgramIslemi>[];
    adimlar: ProgramAdimi[];
}
export interface ProgramListesi { eklenebilir: boolean; programlar: CalismaProgrami[] }

export type ProgramGirdisi = { baslik: string; aciklama?: string | null; sorumluId?: string | null; planlananGun?: number | null };
export type AdimGirdisi = { title?: string; procedure?: string | null; expectedEvidence?: string | null; assigneeId?: string | null; controlId?: string | null };
export type AdimSonucu = Pick<ProgramAdimi, 'designEffectiveness' | 'operatingEffectiveness' | 'testResult' | 'conclusion' | 'sampleId' | 'sampleSize'>;

async function iste<T = void>(yol: string, method = 'GET', govde?: unknown): Promise<T> {
    const ayar: IstekAyari = { method, ...(govde === undefined ? {} : { body: govde instanceof FormData ? govde : JSON.stringify(govde) }) };
    const res = await istek(`${API_BASE_URL}/audit/${yol}`, ayar);
    if (!res.ok) throw await parseApiError(res, 'İşlem tamamlanamadı.');
    const metin = await res.text();
    return (metin ? JSON.parse(metin) : null) as T;
}

export const programApi = {
    liste: (auditId: string) => iste<ProgramListesi>(`audits/${auditId}/program`),
    olustur: (auditId: string, veri: ProgramGirdisi) => iste(`audits/${auditId}/program`, 'POST', veri),
    guncelle: (id: string, veri: Partial<ProgramGirdisi>) => iste(`programs/${id}`, 'PUT', veri),
    islem: (id: string, islem: ProgramIslemi, not?: string) => iste(`programs/${id}/workflow`, 'POST', { islem, not }),
    adimEkle: (id: string, adimlar: AdimGirdisi[]) => iste<{ eklenen: number }>(`programs/${id}/steps`, 'POST', { adimlar }),
    adimGuncelle: (id: string, veri: AdimGirdisi) => iste(`program-steps/${id}`, 'PUT', veri),
    adimSil: (id: string) => iste(`program-steps/${id}`, 'DELETE'),
    sonucKaydet: (id: string, veri: AdimSonucu) => iste(`program-steps/${id}/result`, 'PUT', veri),
    adimIslemi: (id: string, islem: AdimIslemi, not?: string) => iste(`program-steps/${id}/workflow`, 'POST', { islem, not }),
    kanitlar: (id: string) => iste<Kanit[]>(`program-steps/${id}/evidence`),
    kanitEkle: (id: string, dosya: File, bilgi: BulguKanitiBilgisi) => {
        const form = new FormData();
        Object.entries(bilgi).forEach(([alan, deger]) => { if (deger) form.append(alan, deger); });
        form.append('file', dosya);
        return iste(`program-steps/${id}/evidence`, 'POST', form);
    },
};
