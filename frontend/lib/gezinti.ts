import { useSyncExternalStore } from 'react';

/** Bu sekmede gezilen platform adresleri; geri düğmesi kullanıcıyı geldiği ekrana buradan döndürür. */
const adresler: string[] = [];
const dinleyenler = new Set<() => void>();
let donulen: string | null = null;
let onceki: string | null = null;
const yolu = (adres?: string) => adres?.split('?')[0];

export function adresDegisti(adres: string) {
    const son = adresler.length - 1;
    if (yolu(adresler[son]) === yolu(adres)) adresler[son] = adres; // aynı sayfada sekme değişti
    else if (son > 0 && yolu(adresler[son - 1]) === yolu(adres)) {
        adresler.pop();
        adresler[son - 1] = adres;
        donulen = yolu(adres)!;
    } else {
        adresler.push(adres);
        if (adresler.length > 50) adresler.shift();
        donulen = null;
    }
    onceki = adresler[adresler.length - 2] ?? null;
    dinleyenler.forEach(d => d());
}

const dinle = (d: () => void) => { dinleyenler.add(d); return () => { dinleyenler.delete(d); }; };
/** Kullanıcının bu ekrana geldiği platform adresi */
export const useOncekiAdres = () => useSyncExternalStore(dinle, () => onceki, () => null);

const saklanan = new Map<string, unknown>();
/** Listeden bir kayda girip geri dönünce arama, süzgeç ve sayfa olduğu gibi kalır; menüden açılan liste baştan başlar. */
export const listeDurumu = {
    oku: <T>(anahtar: string): T | undefined => {
        const yol = anahtar.split('|')[0];
        return donulen === yol || yolu(adresler[adresler.length - 2]) === yol ? (saklanan.get(anahtar) as T | undefined) : undefined;
    },
    yaz: (anahtar: string, durum: unknown) => { saklanan.set(anahtar, durum); },
};
