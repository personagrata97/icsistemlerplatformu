'use client';

import React, { createContext, Suspense, useContext, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { adresDegisti } from '@/lib/gezinti';

/** Kayıt sayfasında üst çubuğa yazılan kayıt bilgisi. Sayfa adları lib/navigation.ts içindedir. */
interface KayitBasligi { yol: string | null; metin: string }
const KayitContext = createContext<{ kayit: string; yaz: (k: KayitBasligi) => void }>({ kayit: '', yaz: () => { } });

/** Açılan her adresi geri düğmesi için saklar; sekme değişince adres güncellenir. */
function AdresIzleyici() {
    const pathname = usePathname();
    const sorgu = useSearchParams().toString();
    useEffect(() => { adresDegisti(sorgu ? `${pathname}?${sorgu}` : pathname); }, [pathname, sorgu]);
    return null;
}

export function PageTitleProvider({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const [deger, yaz] = useState<KayitBasligi>({ yol: null, metin: '' });
    // Bilgi, yazıldığı sayfayla birlikte tutulur; başka sayfaya geçince ekranda kalmaz.
    return <KayitContext.Provider value={{ kayit: deger.yol === pathname ? deger.metin : '', yaz }}><Suspense fallback={null}><AdresIzleyici /></Suspense>{children}</KayitContext.Provider>;
}

export const useAcikKayit = () => useContext(KayitContext).kayit;

/** Üst çubukta sayfa adının altına açık kaydın numarasını ve adını yazar. */
export function useKayitBasligi(...parcalar: (string | number | null | undefined)[]) {
    const pathname = usePathname();
    const { yaz } = useContext(KayitContext);
    const metin = parcalar.filter(Boolean).join(' · ');
    useEffect(() => { yaz({ yol: pathname, metin }); }, [pathname, metin, yaz]);
}
