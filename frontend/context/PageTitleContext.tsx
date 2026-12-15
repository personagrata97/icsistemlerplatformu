'use client';

import React, { createContext, useContext, useState } from 'react';

export interface PageTitleContextType {
    title: string;
    setTitle: (title: string) => void;
    subtitle?: string;
    setSubtitle: (subtitle: string | undefined) => void;
}

const PageTitleContext = createContext<PageTitleContextType | undefined>(undefined);

export function PageTitleProvider({
    children,
    initialTitle = 'Genel Bakış',
}: {
    children: React.ReactNode;
    initialTitle?: string;
}) {
    const [title, setTitle] = useState(initialTitle);
    const [subtitle, setSubtitle] = useState<string | undefined>(undefined);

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
