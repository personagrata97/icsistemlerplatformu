import { cagir, formVerisi } from './cagir';
import { gunu } from './alanlar';
import type { IzindekiIs } from './izin-api';
import type { OzlukBelgesi } from './ozluk-api';

/** backend/src/ekip/egitim.ts ile aynı tutulur. */
export const EGITIM = {
    ONAYDA: 'Onay Bekliyor', PLANLANDI: 'Planlandı', KATILIM: 'Katılım Onayında', TAMAM: 'Tamamlandı', KATILMADI: 'Katılmadı', RET: 'Reddedildi', IPTAL: 'İptal Edildi',
} as const;
export const KATILIM_BEKLIYOR = 'Katılım Bekliyor';
/** Yöneticinin iş listesine düşen durumlar */
export const YONETICIYI_BEKLEYEN: string[] = [EGITIM.ONAYDA, EGITIM.KATILIM, KATILIM_BEKLIYOR];
export const BELGE_TURLERI = '.pdf,.png,.jpg,.jpeg,.doc,.docx';

/** Son günü gelen eğitim bitmiş sayılır. */
export const egitimBitti = (son: string) => !!son && son.slice(0, 10) <= gunu(new Date());

export interface EgitimGirisi { name: string; provider: string; startDate: string; endDate: string; hours: string; aciklama: string; ucret: string }
export interface EgitimAyrintisi {
    id: string; name: string; provider: string | null; startDate: string; endDate: string; hours: number | null; status: string; description: string | null; created_at: string;
    onaylayan: string | null; onayTarihi: string | null; katilimTarihi: string | null; kararVeren: string | null; kararTarihi: string | null; kararNotu: string | null;
    sahibi: string; toplu: boolean; onaylayanlar: string[]; belgeler: OzlukBelgesi[]; isler: IzindekiIs[]; tahminiUcret: number | null; ucret: number | null; yilUcreti: { yil: number; kisi: number; ekip: number } | null; vazgecebilir: boolean; kararVerebilir: boolean; geriAlabilir: boolean; katilimBildirebilir: boolean;
}
type Sonuc = { id: string; status: string };

/** Kişinin kendi eğitimi ve yöneticisinin kararı. kisi: "ben" ya da ekipteki personelin kimliği */
export const egitimApi = {
    oku: (kisi: string, id: string) => cagir<EgitimAyrintisi>(`ozluk/${kisi}/egitimler/${id}`, 'Eğitim okunamadı.'),
    kaydet: (kisi: string, egitim: EgitimGirisi, belge?: File, id?: string) => cagir<Sonuc>(`ozluk/${kisi}/egitimler${id ? `/${id}` : ''}`, 'Eğitim kaydedilemedi.', id ? 'PUT' : 'POST', formVerisi({ ...egitim }, belge)),
    katilim: (id: string, katildi: boolean, aciklama: string, ucret: string, belge?: File) => cagir<Sonuc>(`ozluk/ben/egitimler/${id}/katilim`, 'Katılım bildirilemedi.', 'POST', formVerisi({ katildi: String(katildi), aciklama, ucret }, belge)),
    karar: (kisi: string, id: string, karar: 'ONAYLA' | 'REDDET', gerekce: string) => cagir(`ozluk/${kisi}/egitimler/${id}/karar`, 'Karar kaydedilemedi.', 'POST', { karar, gerekce: gerekce.trim() || undefined }),
};
