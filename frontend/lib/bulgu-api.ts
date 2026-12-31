import { sorguMetni } from './http';
import { cagir } from './cagir';

/** Tekrar eden bulguda seçilebilecek önceki bulgu */
export interface OncekiBulgu { id: string; code: string | null; title: string; status: string; denetim: string; tarih: string; /** Başlığı yazılmakta olan bulguya benziyor */ benzer: boolean }
export interface BulguDayanagi { id: string; dokumanId: string; kod: string; ad: string; tur: string; surum: string; aciklama: string | null }

export const bulguApi = {
    oncekiler: (sorgu: { auditId: string; birim?: string; baslik?: string; haric?: string }) => cagir<OncekiBulgu[]>(`audit/findings/onceki?${sorguMetni(sorgu)}`, 'Önceki bulgular okunamadı.'),
    dayanaklar: (id: string) => cagir<BulguDayanagi[]>(`audit/findings/${id}/dayanaklar`, 'Dayanaklar okunamadı.'),
    dayanakEkle: (id: string, govde: { dokumanId: string; aciklama: string }) => cagir<void>(`audit/findings/${id}/dayanaklar`, 'Dayanak eklenemedi.', 'POST', govde),
    dayanakCikar: (id: string, dayanakId: string) => cagir<void>(`audit/findings/${id}/dayanaklar/${dayanakId}`, 'Dayanak çıkarılamadı.', 'DELETE'),
};
