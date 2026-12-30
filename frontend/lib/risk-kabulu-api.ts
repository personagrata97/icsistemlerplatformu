import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import { cagir } from './cagir';
import type { BelgeImzasi } from './imza-api';
import type { IslemKaydi } from './logs-api';

export type RiskKabuluKaynagi = 'TEFTIS' | 'KONTROL';
export type RiskKabuluDurumu = 'GORUSTE' | 'IADEDE' | 'ONAYDA' | 'KABUL' | 'REDDEDILDI' | 'DURDURULDU' | 'GERI_CEKILDI' | 'SONA_ERDI';
export type RiskKabuluIslemi = 'GERI_CEK' | 'DUZELT' | 'IADE_ET' | 'OLUMLU_GORUS' | 'OLUMSUZ_GORUS' | 'ONAYLA' | 'ONAY_RED' | 'DURDUR' | 'SONA_ERDIR';

/** Sunucudaki adlarla aynıdır (backend/src/risk-kabulu/risk-kabulu-akisi.ts). */
export const RISK_KABULU_ADI: Record<RiskKabuluDurumu, string> = {
    GORUSTE: 'Risk Yönetimi Görüşünde', IADEDE: 'Birimde Düzeltiliyor', ONAYDA: 'Yönetici Onayında', KABUL: 'Risk Kabul Edildi', REDDEDILDI: 'Reddedildi', DURDURULDU: 'Durduruldu', GERI_CEKILDI: 'Geri Çekildi', SONA_ERDI: 'Sona Erdi',
};
export const RISK_KABULU_KAYNAGI: Record<RiskKabuluKaynagi, string> = { TEFTIS: 'Denetim Bulgusu', KONTROL: 'Kontrol Eksikliği' };

interface Kisi { id: string; displayName: string; title: string | null }
export interface RiskKabulu {
    id: string; kaynak: RiskKabuluKaynagi; kayitId: string; kayitNo: string | null; konu: string; seviye: string; birim: string; durum: RiskKabuluDurumu;
    gerekce: string; onlem: string; bitisTarihi: string; isteyen: Kisi; created_at: string;
    gorus: 'OLUMLU' | 'OLUMSUZ' | null; gorusMetni: string | null; gorusVeren: Kisi | null; gorusTarihi: string | null;
    onayBirimi: string | null; onaylar: { birim: string; makam: string; ad: string; unvan: string | null; tarih: string; not: string }[];
    sonucNotu: string | null; sonucTarihi: string | null; sonucVeren: string | null;
    /** Yalnızca birim ekranında: kişinin onayını bekliyor */
    onayimda?: boolean;
}
export interface RiskKabuluDetayi extends RiskKabulu {
    bolumler: { baslik: string; metin: string }[];
    history: IslemKaydi[];
    onaylayacaklar: string[]; /** Sıradaki onayı verecek yöneticinin makamı */ onayMakami: string | null;
    /** Yönetici onayındaki ya da onaylanmış formun imzaları */
    imza: BelgeImzasi | null;
    islemler: AkisIslemi<RiskKabuluIslemi, 'TALEP'>[];
}
export interface RiskKabuluTalebi { gerekce: string; onlem: string; bitisTarihi: string }
export interface RiskKabuluHazirligi { engel: string | null; onaylayanlar: { birim: string; makam: string; kisiler: { id: string; ad: string; unvan: string | null }[] }[]; atlanan: string[]; riskGorusu: boolean; enGec: string }

const yol = (portal: boolean) => `${portal ? 'portal/' : ''}risk-acceptances`;
/** Birim ve onaylayan yönetici portal ucunu, iç sistemler modülleri kendi ucunu kullanır. */
export const riskKabuluApi = {
    liste: (portal: boolean) => cagir<RiskKabulu[]>(yol(portal), 'Risk kabulleri okunamadı.'),
    getir: (id: string, portal: boolean) => cagir<RiskKabuluDetayi>(`${yol(portal)}/${encodeURIComponent(id)}`, 'Risk kabulü okunamadı.'),
    kaydin: (kaynak: RiskKabuluKaynagi, kayitId: string) => cagir<RiskKabuluDetayi[]>(`risk-acceptances/record/${kaynak}/${encodeURIComponent(kayitId)}`, 'Risk kabulü talepleri okunamadı.'),
    islem: (id: string, islem: RiskKabuluIslemi, not: string | undefined, portal: boolean, sifre?: string) => cagir(`${yol(portal)}/${encodeURIComponent(id)}/workflow`, 'İşlem tamamlanamadı.', 'POST', { islem, not, sifre }),
    duzelt: (id: string, talep: RiskKabuluTalebi) => cagir(`portal/risk-acceptances/${encodeURIComponent(id)}`, 'Talep gönderilemedi.', 'PUT', talep),
    hazirlik: (kaynak: RiskKabuluKaynagi, kayitId: string) => cagir<RiskKabuluHazirligi>(`portal/items/${kaynak}/${encodeURIComponent(kayitId)}/risk-acceptance`, 'Talep bilgileri okunamadı.'),
    iste: (kaynak: RiskKabuluKaynagi, kayitId: string, talep: RiskKabuluTalebi) => cagir<{ id: string }>(`portal/items/${kaynak}/${encodeURIComponent(kayitId)}/risk-acceptance`, 'Talep gönderilemedi.', 'POST', talep),
};
