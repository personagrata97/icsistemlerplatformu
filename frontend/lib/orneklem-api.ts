import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import type { IslemKaydi } from './logs-api';
import type { SavingsFinanceRule } from './audit-api';
import { cagir, dosyaFormu } from './cagir';
import { sorguMetni, UZUN_ISLEM } from './http';
import type { OrneklemeYontemi } from './sampling-yontemleri';

export type InceleSonucu = 'UYGUN' | 'AYKIRI' | 'INCELENEMEDI';
export type VeriKaynagi = 'SOZLESME' | 'TESLIMAT' | 'ODEME';
export type Kapsam = 'TUMU' | 'AYKIRI' | 'AYKIRI_EKSIK';
export type OrneklemIslemi = 'SONUCU_KAYDET' | 'BULGU_OLUSTUR' | 'YENIDEN_AC' | 'SIL';

export interface SecimKurali {
    type: 'filter' | 'sort'; column: string; operator?: string; value?: string; degerler?: string[]; enAz?: string; enCok?: string; direction?: 'asc' | 'desc';
}
export interface EvrenIstegi {
    kaynak: 'DOSYA' | 'SISTEM'; rules: SecimKurali[]; sourceTable?: VeriKaynagi; statusFilter?: string; ruleId?: string; periodMode?: string; kapsam?: Kapsam;
}
export interface OrneklemIstegi extends EvrenIstegi {
    auditId: string; title: string; method: OrneklemeYontemi; sampleSize: number; confidenceLevel?: number; errorRate?: number; expectedErrorRate?: number;
    tolereTutar?: number; beklenenTutar?: number; grupKolonu?: string; tutarKolonu?: string; siklik?: string;
}
export interface Tarama { kaynakAdi: string; taranan: number; aykiri: number; eksik: number; kapsamDisi: number }
export interface EvrenSutunu { ad: string; tur: 'sayi' | 'tarih' | 'metin'; toplam: number | null; grup: number; degerler: string[] | null }
export interface EvrenOnizleme { toplam: number; kalan: number; kolonlar: EvrenSutunu[]; tarama: Tarama | null }
export interface Hazirlik { denetimler: { id: string; auditCode: string | null; title: string }[]; sikliklar: { ad: string; enAz: number }[]; kurallar: SavingsFinanceRule[] }
export interface BuyuklukIstegi {
    parasal?: boolean; guvenDuzeyi: number; evren?: number; kabulSiniri?: number; beklenen?: number; evrenTutari?: number; tolereTutar?: number; beklenenTutar?: number; siklik?: string;
}

export interface Orneklem {
    id: string; auditId: string; title: string; method: string; populationSize: number; sampleSize: number; incelenen: number; deviationsFound: number;
    confidenceLevel: number | string | null; status: string; conclusions: string | null; created_at: string;
    audit: { id: string; title: string; auditCode: string | null };
}
export interface OrneklemKaydi {
    sira: number; veri: Record<string, unknown>; sonuc: InceleSonucu | null; aciklama: string | null; hataliTutar: number | null; inceleyen: string | null; incelemeAni: string | null;
}
export interface OrneklemDetayi extends Orneklem {
    errorRate: number | string | null; expectedErrorRate: number | string | null; testResult: string | null; notes: string | null; creatorName: string | null; updated_at: string;
    populationWorkpaperId: string | null;
    parametreler: {
        kaynak?: 'DOSYA' | 'SISTEM'; kapsam?: Kapsam; kurallar?: SecimKurali[]; grupKolonu?: string; tutarKolonu?: string; siklik?: string; enAzKayit?: number; tolereTutar?: number; beklenenTutar?: number;
    };
    kural: { code: string | null; ad: string } | null;
    bulgu: { id: string; code: string | null; title: string } | null;
    sonuc: { cumle: string; tarama: string | null; satirlar: { ad: string; deger: string; aciklama: string }[]; oneri: 'Kabul' | 'Red' | null };
    kayitlar: OrneklemKaydi[];
    testAdimlari: { id: string; procedure: string | null; status: string }[];
    gecmis: IslemKaydi[];
    incelenebilir: boolean;
    islemler: AkisIslemi<OrneklemIslemi>[];
}

const YOL = 'audit/sampling';
const govde = (istek: object, dosya: File | null) => {
    if (!dosya) return istek;
    const form = dosyaFormu(dosya);
    for (const [ad, deger] of Object.entries(istek)) if (deger !== undefined) form.append(ad, typeof deger === 'object' ? JSON.stringify(deger) : String(deger));
    return form;
};

export const orneklemApi = {
    liste: (f: Record<string, unknown>) => cagir<{ items: Orneklem[]; total: number; sayilar: { toplam: number; incelenen: number; sonuclanan: number; guvenilemez: number } }>(`${YOL}?${sorguMetni(f)}`, 'Örneklemler okunamadı.'),
    getir: (id: string) => cagir<OrneklemDetayi>(`${YOL}/${id}`, 'Örneklem okunamadı.'),
    hazirlik: () => cagir<Hazirlik>(`${YOL}/hazirlik`, 'Denetimler okunamadı.'),
    kurallar: () => cagir<SavingsFinanceRule[]>(`${YOL}/kurallar`, 'Mevzuat kuralları okunamadı.'),
    onizle: (istek: EvrenIstegi, dosya: File | null) => cagir<EvrenOnizleme>(`${YOL}/onizle`, 'Kayıtlar okunamadı.', 'POST', govde(istek, dosya), UZUN_ISLEM),
    buyukluk: (istek: BuyuklukIstegi) => cagir<{ kayit: number; izin: number | null; enAzKayit: number | null }>(`${YOL}/buyukluk`, 'Örneklem büyüklüğü hesaplanamadı.', 'POST', istek),
    olustur: (istek: OrneklemIstegi, dosya: File | null) => cagir<{ id: string; sampleSize: number }>(YOL, 'Örneklem oluşturulamadı.', 'POST', govde(istek, dosya), UZUN_ISLEM),
    incele: (id: string, kayitlar: { sira: number; sonuc: InceleSonucu | null; aciklama?: string; hataliTutar?: number }[]) => cagir<OrneklemDetayi>(`${YOL}/${id}/inceleme`, 'İnceleme kaydedilemedi.', 'POST', { kayitlar }),
    sonuc: (id: string, kanaat: string, degerlendirme: string) => cagir<OrneklemDetayi>(`${YOL}/${id}/sonuc`, 'Sonuç kaydedilemedi.', 'POST', { kanaat, degerlendirme }),
    islem: (id: string, islem: OrneklemIslemi, not?: string) => cagir<{ id: string; code?: string }>(`${YOL}/${id}/workflow`, 'İşlem yapılamadı.', 'POST', { islem, not }),
    dogrula: (id: string, dosya: File) => cagir<{ verified: boolean; message: string }>(`${YOL}/${id}/dogrula`, 'Seçim doğrulanamadı.', 'POST', dosyaFormu(dosya), UZUN_ISLEM),
};
