'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

export interface PageTitleContextType {
    title: string;
    setTitle: (title: string) => void;
    subtitle?: string;
    setSubtitle: (subtitle: string | undefined) => void;
}

const PageTitleContext = createContext<PageTitleContextType | undefined>(undefined);

export function PageTitleProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    // Başlık, onu yazan sayfayla birlikte tutulur; başka sayfaya geçince eski başlık ekranda kalmaz.
    const pathname = usePathname();
    const yol = useRef(pathname);
    yol.current = pathname;
    const [baslik, setBaslik] = useState<{ yol: string | null; metin: string }>({ yol: null, metin: '' });
    const [altBaslik, setAltBaslik] = useState<{ yol: string | null; metin?: string }>({ yol: null });
    const setTitle = useCallback((metin: string) => setBaslik({ yol: yol.current, metin }), []);
    const setSubtitle = useCallback((metin: string | undefined) => setAltBaslik({ yol: yol.current, metin }), []);
    const title = baslik.yol === pathname ? baslik.metin : '';
    const subtitle = altBaslik.yol === pathname ? altBaslik.metin : undefined;

    return (
        <PageTitleContext.Provider value={{ title, setTitle, subtitle, setSubtitle }}>
            {children}
        </PageTitleContext.Provider>
    );
}

export function usePageTitle(): PageTitleContextType {
    const context = useContext(PageTitleContext);
    if (context === undefined) {
        throw new Error('usePageTitle must be used within a PageTitleProvider');
    }
    return context;
}

export function useOptionalPageTitle(): PageTitleContextType | undefined {
    return useContext(PageTitleContext);
}
