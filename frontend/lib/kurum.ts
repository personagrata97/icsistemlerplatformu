import { useEffect, useState, useSyncExternalStore } from 'react';
import { cagir } from './cagir';
import { KURUM_ADRESI, KURUM_TEMASI } from './kurum-adresi';

let surum = '';
const dinleyenler = new Set<() => void>();
const dinle = (f: () => void) => { dinleyenler.add(f); return () => { dinleyenler.delete(f); }; };

/** Açık sayfadaki logo, sekme simgesi ve renk, sayfa yenilenmeden değişir. */
export function kurumuYenile() {
    surum = `?v=${Date.now()}`;
    document.getElementById(KURUM_TEMASI)?.setAttribute('href', KURUM_ADRESI.tema + surum);
    document.querySelectorAll('link[rel="icon"]').forEach(l => l.setAttribute('href', KURUM_ADRESI.simge + surum));
    dinleyenler.forEach(f => f());
}
export const useLogoAdresi = () => KURUM_ADRESI.logo + useSyncExternalStore(dinle, () => surum, () => '');

/** Oturum açılmadan da okunan bilgiler */
export interface KurumOzeti { ad: string; sirketHesabi: boolean }
export function useKurumOzeti(): KurumOzeti | null {
    const [ozet, setOzet] = useState<KurumOzeti | null>(null);
    useEffect(() => { cagir<KurumOzeti>('kurum/kimlik', 'Kurum bilgisi okunamadı.').then(setOzet).catch(() => setOzet(null)); }, []);
    return ozet;
}
