import { useMemo, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { birimKoku, type ModulKodu, MODULLER } from './navigation';

/** Birden çok birime bakan kişinin seçtiği birim, tarayıcıda saklanır. */
const ANAHTAR = 'pharos-birim';
const dinleyenler = new Set<() => void>();
const dinle = (d: () => void) => { dinleyenler.add(d); return () => { dinleyenler.delete(d); }; };
const sec = (birim: string | null) => {
    if (birim) localStorage.setItem(ANAHTAR, birim); else localStorage.removeItem(ANAHTAR);
    dinleyenler.forEach(d => d());
};
const BIRIMSIZ: string[] = [];
export const TUM_BIRIMLER = 'Tüm Birimlerim';

/** Birime iletilen kayıtların açıldığı adres ve kişinin baktığı birim */
export function useBirimEkrani() {
    const { user, yetkili } = useAuth();
    const saklanan = useSyncExternalStore(dinle, () => localStorage.getItem(ANAHTAR), () => null);
    const birimler = user?.birimler ?? BIRIMSIZ, cokBirimli = birimler.length > 1;
    return { kok: birimKoku(yetkili), birimler, cokBirimli, secili: cokBirimli && saklanan && birimler.includes(saklanan) ? saklanan : null, sec };
}

/** Seçili birimin kayıtları. Birim seçilmemişse hepsi görünür ve satırlarda birimin adı yazar. */
export function useBirimKayitlari<T>(kayitlar: T[] | null, birimi: (k: T) => string | (string | null)[]) {
    const { cokBirimli, secili } = useBirimEkrani();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const satirlar = useMemo(() => (kayitlar ?? []).filter(k => !secili || [birimi(k)].flat().includes(secili)), [kayitlar, secili]);
    return { satirlar, birimYazar: cokBirimli && !secili };
}

/** Modülün adı. Birim çalışanının ekranı kendi biriminin adını taşır. */
export function useModulAdi(modul: ModulKodu): string {
    const { birimler, secili } = useBirimEkrani();
    return modul !== 'portal' ? MODULLER[modul].ad : secili ?? (birimler.length > 1 ? TUM_BIRIMLER : birimler[0] ?? MODULLER.portal.ad);
}
