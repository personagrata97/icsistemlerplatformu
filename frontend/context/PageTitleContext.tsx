'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** Kayıt sayfasında üst çubuğa yazılan kayıt bilgisi. Sayfa adları lib/navigation.ts içindedir. */
interface KayitBasligi { yol: string | null; metin: string }
const KayitContext = createContext<{ kayit: string; yaz: (k: KayitBasligi) => void }>({ kayit: '', yaz: () => { } });

export function PageTitleProvider({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const [deger, yaz] = useState<KayitBasligi>({ yol: null, metin: '' });
    // Bilgi, yazıldığı sayfayla birlikte tutulur; başka sayfaya geçince ekranda kalmaz.
    return <KayitContext.Provider value={{ kayit: deger.yol === pathname ? deger.metin : '', yaz }}>{children}</KayitContext.Provider>;
}

export const useAcikKayit = () => useContext(KayitContext).kayit;

/** Üst çubukta sayfa adının altına açık kaydın numarasını ve adını yazar. */
export function useKayitBasligi(...parcalar: (string | number | null | undefined)[]) {
    const pathname = usePathname();
    const { yaz } = useContext(KayitContext);
    const metin = parcalar.filter(Boolean).join(' · ');
    useEffect(() => { yaz({ yol: pathname, metin }); }, [pathname, metin, yaz]);
}
