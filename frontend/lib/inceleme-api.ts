import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir, dosyaFormu } from './cagir';
import { sorguMetni, UZUN_ISLEM } from './http';
import type { Kanit, KanitBilgisi } from './kanit-api';
import type { IslemKaydi } from './logs-api';
import type { MusteriKaydi, UyumNotu } from './yaptirim';

/** Sözlükler backend/src/sanction/inceleme/inceleme-akisi.ts ile aynı tutulur. */
export const INCELEME_ADI = { INCELEMEDE: 'İnceleniyor', ONAYDA: 'Onay Bekliyor', SONUCLANDI: 'Sonuçlandı' } as const;
export const NEDEN = { YUKSEK_RISK: 'Yüksek risk puanı', KAMU_GOREVI: 'Kamusal nüfuz sahibi', OLUMSUZ_HABER: 'Olumsuz haber', BELGE: 'Tutarsız bilgi ya da belge', DONEMLIK: 'Dönemlik inceleme', DIGER: 'Diğer' } as const;
export const SONUC = { DEVAM: 'Olağan ilişki sürsün', TEDBIRLI: 'Sıkılaştırılmış tedbirle sürsün', SONLANDIR: 'İş ilişkisi sonlandırılsın' } as const;
export const KAYNAK = { TICARET_SICILI: 'Ticaret Sicili Gazetesi', RESMI_GAZETE: 'Resmî Gazete', TMSF: 'TMSF', BASIN: 'Basın ve internet', KURUM: 'Kurum içi kayıtlar' } as const;
export const KAYNAK_SONUCU = { TEMIZ: 'Olumsuz kayıt yok', KAYIT: 'Olumsuz kayıt var', GEREKMEZ: 'İlgisi yok' } as const;
export const RISK_SEVIYESI = { YUKSEK: 'Yüksek', ORTA: 'Orta', DUSUK: 'Düşük' } as const;

export type IncelemeDurumu = keyof typeof INCELEME_ADI;
export type IncelemeNedeni = keyof typeof NEDEN;
export type IncelemeSonucu = keyof typeof SONUC;
export type RiskSeviyesi = keyof typeof RISK_SEVIYESI;
export type IncelemeIslemi = 'ONER' | 'GERI_CEK' | 'IADE_ET' | 'ONAYLA' | 'YENIDEN_AC';
interface Kisi { id: string; displayName: string }
export interface RiskNedeni { ad: string; puan: number | null }

export interface IncelemeSatiri {
    id: string; no: string; neden: IncelemeNedeni; durum: IncelemeDurumu; sonuc: IncelemeSonucu | null; sonrakiTarih: string | null; created_at: string; musteri: string; sorumlu: Kisi | null; risk: { puan: number; seviye: RiskSeviyesi } | null;
}
export interface IncelemeListesi { items: IncelemeSatiri[]; total: number; sorumlular: { id: string; displayName: string }[]; ozet: { incelemede: number; onayda: number; sonuclanan: number; tedbirli: number } }
export interface RiskSatiri {
    musteriId: string; ad: string; tur: string; uyruk: string | null; sube: string | null; puan: number; seviye: RiskSeviyesi; nedenler: RiskNedeni[]; inceleme: { id: string; no: string; durum: IncelemeDurumu } | null;
}
export interface RiskListesi { items: RiskSatiri[]; total: number; ozet: { yuksek: number; orta: number; dusuk: number; sonDegisiklik: string | null } }

export interface IncelemeIcerigi {
    neden: IncelemeNedeni; sorumluId: string | null; bilgiler: { amac: string; faaliyet: string; fonKaynagi: string };
    kaynaklar: { kod: keyof typeof KAYNAK; sonuc: keyof typeof KAYNAK_SONUCU | null; not: string }[];
}
export interface IncelemeDetayi extends IncelemeIcerigi {
    id: string; no: string; musteriId: string; aciklama: string; durum: IncelemeDurumu; sonuc: IncelemeSonucu | null; sonrakiTarih: string | null; riskPuani: number | null; oneriTarihi: string | null; kararTarihi: string | null; created_at: string; updated_at: string;
    sorumlu: Kisi | null; baslatan: Kisi | null; oneren: Kisi | null; kararVeren: Kisi | null; musteri: MusteriKaydi; risk: { puan: number; seviye: RiskSeviyesi; nedenler: RiskNedeni[] } | null;
    notlar: UyumNotu[]; belgeler: Kanit[]; history: IslemKaydi[]; digerleri: { id: string; no: string; durum: IncelemeDurumu; sonuc: IncelemeSonucu | null; created_at: string }[]; sorumlular: (Kisi & { title: string | null })[];
    onayGerekir: boolean; enGecTarih: string; duzenlenir: boolean; islemler: AkisIslemi<IncelemeIslemi>[];
}

const YOL = 'sanction/reviews', RISK = 'sanction/customer-risks';
const kayit = (id: string, son = '') => `${YOL}/${encodeURIComponent(id)}${son && `/${son}`}`;

export const incelemeApi = {
    liste: (suzgec: object) => cagir<IncelemeListesi>(`${YOL}?${sorguMetni({ ...suzgec })}`, 'Müşteri incelemeleri okunamadı.'),
    riskler: (suzgec: object) => cagir<RiskListesi>(`${RISK}?${sorguMetni({ ...suzgec })}`, 'Müşteri riskleri okunamadı.'),
    puanlariYenile: () => cagir<{ musteri: number; degisen: number; acilan: number }>(`${RISK}/refresh`, 'Risk puanları hesaplanamadı.', 'POST', undefined, UZUN_ISLEM),
    ac: (b: { musteriNo: string; neden: IncelemeNedeni; aciklama: string }) => cagir<{ id: string }>(YOL, 'İnceleme açılamadı.', 'POST', b),
    getir: (id: string) => cagir<IncelemeDetayi>(kayit(id), 'İnceleme okunamadı.'),
    kaydet: (id: string, b: IncelemeIcerigi, surum: string) => cagir<IncelemeDetayi>(kayit(id), 'İnceleme kaydedilemedi.', 'PUT', { ...b, surum }),
    oner: (id: string, s: { sonuc: IncelemeSonucu; sonrakiTarih?: string; gerekce: string }) => cagir<IncelemeDetayi>(kayit(id, 'result'), 'Sonuç kaydedilemedi.', 'POST', s),
    islem: (id: string, islem: IncelemeIslemi, not?: string) => cagir<IncelemeDetayi>(kayit(id, 'workflow'), 'İşlem yapılamadı.', 'POST', { islem, not }),
    belge: (id: string, dosya: File, bilgi: KanitBilgisi) => {
        const f = dosyaFormu(dosya);
        Object.entries(bilgi).forEach(([k, v]) => { if (v) f.append(k, String(v)); });
        return cagir(kayit(id, 'evidence'), 'Belge eklenemedi.', 'POST', f, UZUN_ISLEM);
    },
};
