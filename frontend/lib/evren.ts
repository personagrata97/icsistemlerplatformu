import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir } from './cagir';
import type { DEGISIMLER, DUZEYLER, ETKINLIKLER, SEVIYELER } from './evren-sabitleri';
import { riskSeviyesi } from './kontrol';
import type { IslemKaydi } from './logs-api';
import type { RiskLevel } from './risk-colors';

export * from './evren-sabitleri';

export type Duzey = typeof DUZEYLER[number];
export type Etkinlik = typeof ETKINLIKLER[number];
export type Degisim = typeof DEGISIMLER[number];
export type Seviye = typeof SEVIYELER[number];
export type EvrenIslemi = 'DEGERLENDIR' | 'DUZENLE' | 'PASIFE_AL' | 'ETKINLESTIR' | 'SIL';
export type Oge = 'surec' | 'risk' | 'kontrol';
export interface Kimlik { id: string }

/** Kullanıcının birim için verdiği değerler; risk puanı bunlardan ve sistemdeki kayıtlardan hesaplanır. */
export interface Etkenler {
    maliEtki: Duzey | null; suistimal: Duzey | null; islemHacmi: Duzey | null; karmasiklik: Duzey | null; kritiklik: Duzey | null; kontrolEtkinligi: Etkinlik | null;
    calisanSayisi: number | null; degisim: Degisim[];
}
export interface Degerlendirme extends Etkenler { degerlendirmeNotu: string | null; elleSeviye: Seviye | null; elleGerekce: string | null }
export interface RiskPuani { dogal: number; puan: number; seviye: Seviye; dokum: { ad: string; deger: string; puan: number }[] }

export interface EvrenBilgisi {
    name: string; orgUnitId: string | null; code: string; description: string | null; denetimAraligi: number | null; tahminiGun: number | null; oncekiDenetim: string | null;
    zorunluDenetim: boolean; zorunluDayanak: string | null;
}
interface EvrenKaydi extends EvrenBilgisi, Omit<Degerlendirme, 'degisim'> {
    degisim: string | null;
    id: string; type: string; sube: boolean; status: 'Aktif' | 'Pasif'; durumGerekcesi: string | null; seviye: Seviye | null; acikBulguSayisi: number;
    degerlendirildi: string | null; degerlendiren: string | null; degerlendirmeBekliyor: boolean;
    sonDenetim: { id: string | null; no: string | null; sonuc: string | null; tarih: string } | null;
    aralik: number | null; siradakiDenetim: string | null;
}
export interface EvrenBirimi extends EvrenKaydi { puan: number | null; dogalDuzey: Duzey | null }
export type Harita = Record<Duzey, Record<Etkinlik, Seviye>>;
export interface Evren { birimler: EvrenBirimi[]; harita: Harita }

export interface SurecBilgisi { name: string; description: string | null; owner: string | null }
export interface SurecRiskiBilgisi { name: string; description: string | null; olasilik: number | null; etki: number | null }
export interface SurecKontroluBilgisi { name: string; description: string | null; owner: string | null; type: string | null; frequency: string | null; method: string | null; controlItemId: string | null }
export interface SurecKontrolu extends SurecKontroluBilgisi {
    id: string; code: string; aktif: boolean;
    sonTest: { sonuc: string | null; tarih: string | null; denetimId: string; denetimNo: string | null } | null;
    controlItem: { code: string; status: string; sonTestSonucu: string | null; sonTestTarihi: string | null } | null;
}
export interface SurecRiski extends SurecRiskiBilgisi { id: string; code: string; aktif: boolean; controls: SurecKontrolu[] }
export interface Surec extends SurecBilgisi { id: string; aktif: boolean; risks: SurecRiski[] }

export interface EvrenDetayi extends EvrenKaydi {
    hesap: RiskPuani | null;
    surecler: Surec[];
    denetimler: { id: string; auditCode: string | null; title: string; type: string; status: string; opinion: string | null; plannedStartDate: string | null; actualEndDate: string | null }[];
    bulgular: { id: string; code: string | null; title: string; risk: string; status: string; dueDate: string | null; audit: { auditCode: string | null } | null }[];
    planlar: { id: string; title: string; year: number; startDate: string | null; endDate: string | null; plan: { id: string; title: string; status: string } }[];
    history: IslemKaydi[];
    islemler: AkisIslemi<EvrenIslemi>[];
}

/** Bütün birimlerin kontrol listesindeki satır */
export interface KontrolSatiri extends SurecKontrolu { surec: string; birim: { id: string; name: string }; risk: { code: string; name: string; olasilik: number | null; etki: number | null } }
/** Denetim ve bulgu pencerelerindeki seçim ağacı */
export interface SurecSecimi { id: string; name: string; risks: { id: string; code: string; name: string; olasilik: number | null; etki: number | null; controls: { id: string; code: string; name: string }[] }[] }
export interface BirimSecenegi { id: string; name: string; type: string; seviye: Seviye | null }
export interface AlinabilirKontrol { anahtar: string; kod: string; kontrol: string; aciklama: string | null; surec: string | null; risk: string | null; tur: string; siklik: string; ekli: boolean }

/** Olasılık ve etkisi belirlenmemiş riskin seviyesi yoktur. */
export const surecRiski = (r: { olasilik: number | null; etki: number | null }): RiskLevel | null => (r.olasilik && r.etki ? riskSeviyesi(r.olasilik, r.etki) : null);

const YOL = 'audit/evren';
const KAYDEDILEMEDI = 'Kayıt yapılamadı.';
const OGE_YOLU: Record<Oge, string> = { surec: 'surecler', risk: 'riskler', kontrol: 'kontroller' };
export const evrenApi = {
    liste: () => cagir<Evren>(YOL, 'Denetim evreni okunamadı.'),
    secim: () => cagir<BirimSecenegi[]>(`${YOL}/secim`, 'Birimler okunamadı.'),
    eklenebilir: () => cagir<{ id: string; code: string; name: string; type: string }[]>(`${YOL}/eklenebilir`, 'Organizasyondaki birimler okunamadı.'),
    birimleriEkle: (birimler: string[]) => cagir<{ eklenen: number }>(`${YOL}/birimler`, 'Birimler eklenemedi.', 'POST', { birimler }),
    konuEkle: (konu: { name: string; description: string }) => cagir<Kimlik>(`${YOL}/konular`, 'Denetim konusu eklenemedi.', 'POST', konu),
    birim: (id: string) => cagir<EvrenDetayi>(`${YOL}/${id}`, 'Birim okunamadı.'),
    guncelle: (id: string, bilgi: EvrenBilgisi) => cagir<EvrenDetayi>(`${YOL}/${id}`, KAYDEDILEMEDI, 'PUT', bilgi),
    onizle: (id: string, etkenler: Etkenler) => cagir<{ hesap: RiskPuani | null }>(`${YOL}/${id}/onizle`, 'Puan hesaplanamadı.', 'POST', etkenler),
    degerlendir: (id: string, d: Degerlendirme) => cagir<EvrenDetayi>(`${YOL}/${id}/degerlendir`, KAYDEDILEMEDI, 'POST', d),
    islem: (id: string, islem: EvrenIslemi, not?: string) => cagir(`${YOL}/${id}/islem`, 'İşlem yapılamadı.', 'POST', { islem, not }),

    kontroller: (birimId?: string) => cagir<KontrolSatiri[]>(`${YOL}/kontroller${birimId ? `?birimId=${birimId}` : ''}`, 'Kontroller okunamadı.'),
    surecler: (id: string) => cagir<SurecSecimi[]>(`${YOL}/${id}/surecler`, 'Süreçler okunamadı.'),
    /** ustId: süreç için birim, risk için süreç, kontrol için risk */
    ogeEkle: (oge: Oge, ustId: string, bilgi: object) => cagir<Kimlik>(`${YOL}/${{ surec: `${ustId}/surecler`, risk: `surecler/${ustId}/riskler`, kontrol: `riskler/${ustId}/kontroller` }[oge]}`, KAYDEDILEMEDI, 'POST', bilgi),
    ogeGuncelle: (oge: Oge, id: string, bilgi: object) => cagir<Kimlik>(`${YOL}/${OGE_YOLU[oge]}/${id}`, KAYDEDILEMEDI, 'PUT', bilgi),
    ogeCikar: (oge: Oge, id: string) => cagir<{ silindi: boolean }>(`${YOL}/oge/${oge}/${id}`, 'Kayıt çıkarılamadı.', 'DELETE'),
    ogeGeriAl: (oge: Oge, id: string) => cagir(`${YOL}/oge/${oge}/${id}/geri-al`, 'Kayıt geri alınamadı.', 'POST'),
    alinabilir: (id: string) => cagir<{ envanter: AlinabilirKontrol[]; hazir: AlinabilirKontrol[] }>(`${YOL}/${id}/alinabilir`, 'Kontroller okunamadı.'),
    kontrolleriAl: (id: string, kaynak: 'ENVANTER' | 'HAZIR', secilenler: string[]) => cagir<{ eklenen: number }>(`${YOL}/${id}/kontroller-al`, 'Kontroller eklenemedi.', 'POST', { kaynak, secilenler }),
};
