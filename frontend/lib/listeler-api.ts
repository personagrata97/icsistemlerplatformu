import { useEffect, useSyncExternalStore } from 'react';
import { cagir } from './cagir';
import type { ModulKodu } from './navigation';

/** backend/src/common/listeler/listeler.ts ile aynı kodlar */
export type ListeKodu = 'DENETIM_TURU' | 'BULGU_KATEGORISI' | 'KOK_NEDEN' | 'OLAY_TURU' | 'DISIPLIN_ONERISI' | 'CALISMA_TURU_AUDIT' | 'CALISMA_TURU_CONTROL' | 'ETIK_KONU' | 'BIRIM_TURU' | 'IZIN_TURU';
export interface Secili { ad: string; ozellik: string | null; aciklama: string | null; aktif: boolean }

let listeler: Record<ListeKodu, Secili[]> | null = null, okunan: Promise<unknown> | null = null;
const BOS: Secili[] = [], dinleyenler = new Set<() => void>();
const dinle = (f: () => void) => { dinleyenler.add(f); return () => { dinleyenler.delete(f); }; };

export const listeleriOku = () => (okunan = cagir<Record<ListeKodu, Secili[]>>('listeler/secenekler', 'Seçim listeleri okunamadı.')
    .then(l => { listeler = l; dinleyenler.forEach(f => f()); }).catch(() => { okunan = null; }));

/** Listenin bütün seçenekleri, sırasıyla; pasif olanlar dahildir. */
export function useSecenekler(kod: ListeKodu): Secili[] {
    useEffect(() => { if (!okunan) listeleriOku(); }, []);
    return useSyncExternalStore(dinle, () => listeler?.[kod] ?? BOS, () => BOS);
}
/** Seçim kutusu için: etkin seçenekler ve kaydın taşıdığı, artık seçilemeyen değerler */
export const secimler = (liste: Secili[], ...mevcut: (string | null | undefined)[]) => {
    const secilebilir = liste.filter(s => s.aktif || mevcut.includes(s.ad)), adlar = liste.map(s => s.ad);
    return [...mevcut.filter((m): m is string => !!m && !adlar.includes(m)).map(m => ({ value: m, label: m, subtitle: undefined as string | undefined })), ...secilebilir.map(s => ({ value: s.ad, label: s.ad, subtitle: s.aciklama ?? undefined }))];
};
export const ozelligi = (liste: Secili[], ad?: string | null) => liste.find(s => s.ad === ad)?.ozellik ?? null;

export interface ListeSatiri { kod: ListeKodu; ad: string; modul: ModulKodu | 'ethics'; aciklama: string; secenek: number; pasif: number }
export interface Secenek { id: string; ad: string; aciklama: string | null; ozellik: string | null; isActive: boolean; kayit: number }
export interface TanimsizDeger { ad: string; kayit: number }
export interface ListeDetayi {
    kod: ListeKodu; ad: string; modul: ListeSatiri['modul']; aciklama: string;
    ozellikler: Record<string, { ad: string; aciklama: string }>; secenekler: Secenek[]; tanimsiz: TanimsizDeger[];
}
export interface SecenekGirdisi { ad: string; aciklama?: string; ozellik?: string; kisaltma?: string }

/** Değişiklikten sonra açık formlar da yeni listeyi görür. */
const degistir = async <T>(islem: Promise<T>) => { const sonuc = await islem; await listeleriOku(); return sonuc; };
const S = 'listeler/secenek';
export const listeApi = {
    listeler: () => cagir<ListeSatiri[]>('listeler', 'Listeler okunamadı.'),
    getir: (kod: string) => cagir<ListeDetayi>(`listeler/${kod}`, 'Liste okunamadı.'),
    kaydet: (kod: ListeKodu, id: string | null, g: SecenekGirdisi) => degistir(cagir<{ id: string; degisen?: number }>(id ? `${S}/${id}` : `listeler/${kod}`, 'Seçenek kaydedilemedi.', id ? 'PUT' : 'POST', g)),
    durum: (id: string, aktif: boolean) => degistir(cagir(`${S}/${id}/durum`, 'Seçeneğin durumu değiştirilemedi.', 'POST', { aktif })),
    sirala: (id: string, yon: 'yukari' | 'asagi') => degistir(cagir(`${S}/${id}/sira`, 'Sıra değiştirilemedi.', 'POST', { yon })),
    sil: (id: string) => degistir(cagir(`${S}/${id}`, 'Seçenek silinemedi.', 'DELETE')),
    bagla: (ad: string, secenekId: string) => cagir<{ degisen: number }>('listeler/bagla', 'Kayıtlar güncellenemedi.', 'POST', { ad, secenekId }),
    /** Girişsiz bildirim formu için */
    etikKonulari: () => cagir<string[]>('audit/ethics/konular', 'Bildirim konuları okunamadı.'),
};
