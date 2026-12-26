import { gunu } from './alanlar';
import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';
import { istek } from './http';
import type { Izin } from './izin-api';
import type { IsSekmesi, PanelIsi } from './panel';

export type CalismaModulu = 'audit' | 'control' | 'risk' | 'sanction';
/** Kurumda geçen süre ve ondan uzunsa bütün çalışma hayatı */
export interface Kidem { kurumda: string | null; toplam: string | null }
export interface Bilgilerim {
    id: string; displayName: string; email: string | null; department: string | null; title: string | null; registerNumber: string | null; phoneNumber: string | null;
    jobStartDate: string | null; photoUrl: string | null; summary: string | null; skills: string[]; languages: string[]; roller: string[]; kidem: Kidem;
    /** Yalnızca ay ve gün: "12-24" */
    birthDay: string | null; celebrationsHidden: boolean; epostaBildirimi: boolean;
}
/** Kişinin sorumlu olduğu ya da işlem yaptığı kayıt */
export interface Kaydim { id: string; tur: string; kod: string | null; baslik: string; birim: string | null; risk: string | null; durum: string; termin: string | null; bitti: boolean; yol: string }
export type TerminDurumu = 'Termini Geçen' | '30 Gün İçinde Dolacak';
export const terminDurumu = ({ bitti, termin }: Kaydim): TerminDurumu | null => {
    if (bitti || !termin) return null;
    const gun = gunu(termin);
    return gun < gunu(new Date()) ? 'Termini Geçen' : gun <= gunu(Date.now() + 30 * 864e5) ? '30 Gün İçinde Dolacak' : null;
};
export interface Beyanim {
    id: string; year: number | null; declarationType: string; hasConflict: boolean; conflictDetails: string | null; status: string; declaredAt: string | null; reviewNotes: string | null;
    audit: { id: string; title: string; auditCode: string | null } | null;
}
type Kisi = { id: string; displayName: string; title: string | null };
export interface CalismaAlani {
    profil: Bilgilerim;
    isler: Record<IsSekmesi, { toplam: number; kayitlar: PanelIsi[] }>;
    kayitlar: Kaydim[];
    izin: { yil: number; onayli: number; bekleyen: number; kayitlar: Izin[]; vekaletler: { id: string; startDate: string; endDate: string; workdays: number; user: Kisi }[]; vekiller: Kisi[]; onaylayanlar: string[] };
    beyanlar: Beyanim[];
}
export interface BeyanGirisi { declarationType: 'Yıllık'; year: number; hasConflict: boolean; conflictDetails?: string }

async function cagir<T>(yol: string, hata: string, method = 'GET', govde?: object): Promise<T> {
    const res = await istek(`${API_BASE_URL}/profile/me${yol}`, { method, ...(govde && { body: JSON.stringify(govde) }) });
    if (!res.ok) throw await parseApiError(res, hata);
    return res.json();
}
export const profileApi = {
    bilgilerim: () => cagir<Bilgilerim>('', 'Bilgileriniz okunamadı.'),
    calismaAlani: (modul: CalismaModulu) => cagir<CalismaAlani>(`/workspace/${modul}`, 'Çalışma alanınız okunamadı.'),
    guncelle: (bilgi: { phoneNumber: string; summary?: string; skills?: string[]; languages?: string[]; birthDay?: string; celebrationsHidden?: boolean; epostaBildirimi: boolean }) => cagir('', 'Bilgileriniz kaydedilemedi.', 'PATCH', bilgi),
    /** Yürürlükteki beyandan sonra ortaya çıkan çıkar çatışması */
    degisiklikBildir: async (beyanId: string, bildirim: { conflictDetails: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/independence/${beyanId}`, { method: 'PUT', body: JSON.stringify({ ...bildirim, hasConflict: true }) });
        if (!res.ok) throw await parseApiError(res, 'Değişiklik bildirilemedi.');
    },
    beyanVer: (beyan: BeyanGirisi) => cagir('/independence', 'Beyan kaydedilemedi.', 'POST', beyan),
};
