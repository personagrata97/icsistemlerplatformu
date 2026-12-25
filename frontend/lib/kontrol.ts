import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import type { Aksiyon, AksiyonListesi } from './aksiyon';
import type { Kanit } from './kanit-api';
import type { IslemKaydi } from './logs-api';
import type { RiskLevel } from './risk-colors';

export * from './kontrol-sabitleri';

export const riskSeviyesi = (olasilik: number, etki: number): RiskLevel => {
    const puan = olasilik * etki;
    return puan >= 20 ? 'Kritik' : puan >= 15 ? 'Yüksek' : puan >= 10 ? 'Orta' : 'Düşük';
};

export interface Kisi { id: string; displayName: string; title: string | null }
export interface KontrolOzeti { id: string; code: string; title: string; department: string }
export interface SunucuSuzgeci { page: number; pageSize: number; ara?: string; sortBy?: string; sortDir?: string }
interface Liste<T, O> { items: T[]; total: number; ozet: O; birimler: string[] }

// ---------------------------------------------------------------- Kontrol
export interface KontrolBilgisi {
    title: string; description: string | null; processName: string | null; riskTitle: string | null; dayanak: string | null; department: string; ownerId: string | null;
    type: string; method: string; frequency: string; component: string; keyControl: boolean; likelihood: number | null; impact: number | null; testAraligi: number;
}
export interface Kontrol extends KontrolBilgisi {
    id: string; code: string; status: string; statusReason: string | null; owner: Kisi | null; kutuphaneKodu: string | null;
    sonTestTarihi: string | null; sonTestSonucu: string | null; sonrakiTest: string | null; created_at: string;
}
export type KontrolListesi = Liste<Kontrol, { aktif: number; geciken: number; hic: number; etkinDegil: number }>;
export type KontrolIslemi = 'DUZENLE' | 'YURURLUKTEN_KALDIR' | 'YURURLUGE_AL' | 'SIL';
export interface KontrolDetayi extends Kontrol {
    olusturan: string | null;
    testler: (TestBilgisi & { id: string; status: string; tester: Kisi })[];
    eksiklikler: { id: string; code: string; title: string; severity: string; status: string; created_at: string }[];
    degerlendirmeler: { id: string; rating: string | null; justification: string | null; likelihood: number | null; impact: number | null; assessment: { id: string; donem: string; department: string; reviewedAt: string | null } }[];
    history: IslemKaydi[];
    islemler: AkisIslemi<KontrolIslemi, 'FORM'>[];
}
export interface FormBilgileri { birimler: { birim: string; kisiler: { id: string; ad: string; unvan: string | null }[] }[]; surecler: string[] }
export interface KutuphaneKontrolu extends Omit<KontrolBilgisi, 'department' | 'ownerId'> { kod: string; eklenen: { id: string; code: string; department: string }[] }
export interface Bilesen { ad: string; kontrol: number; etkin: number; kismen: number; etkinDegil: number; testEdilmeyen: number; geciken: number }
export interface RiskNoktasi {
    id: string; code: string; title: string; department: string; riskTitle: string | null; sonTestSonucu: string | null;
    once: { olasilik: number; etki: number } | null; kalan: { olasilik: number; etki: number; donem: string } | null;
}

// ---------------------------------------------------------------- Test
export interface TestBilgisi {
    donemBas: string | null; donemSon: string | null; testDate: string; testType: string; testMethod: string;
    populationSize: number | null; sampleSize: number | null; deviationCount: number; result: string | null; description: string | null;
}
export interface KontrolTesti extends TestBilgisi { id: string; status: string; control: KontrolOzeti; tester: Kisi; controlId: string; testerId: string }
export type TestListesi = Liste<KontrolTesti, { taslak: number; onayda: number; etkin: number; etkinDegil: number }>;
export type TestIslemi = 'DUZENLE' | 'SIL' | 'ONAYA_GONDER' | 'GERI_AL' | 'IADE_ET' | 'ONAYLA' | 'EKSIKLIK_AC' | 'YENIDEN_AC';
export interface TestDetayi extends KontrolTesti {
    submittedAt: string | null; reviewedAt: string | null; reviewer: Kisi | null; returnReason: string | null;
    deficiencies: { id: string; code: string; title: string; status: string }[];
    evidences: Kanit[]; kanitEklenebilir: boolean;
    islemler: AkisIslemi<TestIslemi, 'FORM' | 'EKSIKLIK'>[];
}

// ---------------------------------------------------------------- Eksiklik
export interface EksiklikBilgisi { title: string; description: string; severity: string; rootCause: string | null; recommendation: string | null }
export interface EksiklikKaynagi { controlId: string; testId?: string; assessmentItemId?: string }
export interface Eksiklik extends EksiklikBilgisi {
    id: string; code: string; status: string; responsibleUnit: string; responsibleUser: Kisi | null; replyDeadline: string | null; sentToUnitAt: string | null; created_at: string; control: KontrolOzeti;
    aksiyonlar: { terminTarihi: string; durum: string }[];
}
export type EksiklikListesi = Liste<Eksiklik, { taslak: number; birimde: number; kararBekleyen: number; aksiyonda: number; geciken: number }>;
export type EksiklikIslemi = 'DUZENLE' | 'SIL' | 'BIRIME_GONDER' | 'DUZELTMEYE_AL' | 'SURE_DEGISTIR' | 'YANITI_IADE_ET' | 'PLANI_KABUL_ET' | 'UST_YONETIME_SUN' | 'KARAR_GIR' | 'KARARI_DUZELT' | 'AKSIYON_EKLE' | 'GERI_CEK' | 'KAPAT' | 'YENIDEN_AC';
export type EksiklikPenceresi = 'FORM' | 'GONDER' | 'KARAR' | 'AKSIYON' | 'SURE';
export type KontrolAksiyonu = Aksiyon & { olusturanId: string; olusturan: Kisi };
export interface EksiklikDetayi extends Omit<Eksiklik, 'aksiyonlar'> {
    createdBy: Kisi; responsibleUserId: string | null; unitResponse: string | null; unitResponseReason: string | null; unitRespondedAt: string | null; yanitlayan: Kisi | null; returnReason: string | null;
    kararMakami: string | null; kararTarihi: string | null; kararGerekcesi: string | null; riskKabul: boolean;
    closingRemarks: string | null; closedAt: string | null; closedBy: Kisi | null;
    test: { id: string; testDate: string } | null; assessmentItem: { assessment: { id: string; donem: string } } | null;
    aksiyonlar: KontrolAksiyonu[]; history: IslemKaydi[]; islemler: AkisIslemi<EksiklikIslemi, EksiklikPenceresi>[];
}
export type KontrolAksiyonListesi = AksiyonListesi<KontrolAksiyonu & { deficiencyId: string; eksiklik: { id: string; code: string; title: string; severity: string; status: string; responsibleUnit: string } }>;

// ---------------------------------------------------------------- Öz değerlendirme
export interface Degerlendirme { id: string; donem: string; department: string; sonTarih: string | null; status: string; respondedAt: string | null; respondedBy: Kisi | null; reviewedAt: string | null; kontrol: number; etkinOlmayan: number }
export interface DegerlendirmeListesi { items: Degerlendirme[]; total: number; ozet: { birimde: number; onayBekleyen: number; onaylanan: number; geciken: number }; donemler: string[] }
export type DegerlendirmeIslemi = 'IPTAL_ET' | 'SURE_DEGISTIR' | 'IADE_ET' | 'ONAYLA' | 'YENIDEN_AC';
export interface DegerlendirmeSatiri {
    id: string; controlId: string; rating: string | null; justification: string | null; likelihood: number | null; impact: number | null;
    control: { id: string; code: string; title: string; riskTitle: string | null; likelihood: number | null; impact: number | null; sonTestSonucu: string | null };
    deficiencies: { id: string; code: string }[];
}
export interface DegerlendirmeDetayi extends Omit<Degerlendirme, 'kontrol' | 'etkinOlmayan'> {
    returnReason: string | null; requestedBy: Kisi; created_at: string; reviewer: Kisi | null; items: DegerlendirmeSatiri[]; history: IslemKaydi[]; islemler: AkisIslemi<DegerlendirmeIslemi, 'SURE'>[];
}
