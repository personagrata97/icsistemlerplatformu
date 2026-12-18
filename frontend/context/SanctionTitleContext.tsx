'use client';

import React, { createContext, useContext, useState } from 'react';
import { useOptionalPageTitle } from './PageTitleContext';

interface SanctionTitleContextType {
    title: string;
    subtitle: string;
    setTitle: (title: string) => void;
    setSubtitle: (subtitle: string) => void;
}

const SanctionTitleContext = createContext<SanctionTitleContextType>({
    title: 'Yaptırım Paneli',
    subtitle: 'Anlık yaptırım taramaları ve MASAK uyum göstergeleri',
    setTitle: () => {},
    setSubtitle: () => {},
});

export const SanctionTitleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const parentPageTitle = useOptionalPageTitle();
    const [localTitle, setLocalTitle] = useState('Yaptırım Paneli');
    const [localSubtitle, setLocalSubtitle] = useState('Anlık yaptırım taramaları ve MASAK uyum göstergeleri');

    const title = parentPageTitle ? parentPageTitle.title : localTitle;
    const setTitle = parentPageTitle ? parentPageTitle.setTitle : setLocalTitle;
    const subtitle = (parentPageTitle ? parentPageTitle.subtitle : localSubtitle) || '';
    const setSubtitle = parentPageTitle ? parentPageTitle.setSubtitle : setLocalSubtitle;

    return (
        <SanctionTitleContext.Provider value={{ title, subtitle, setTitle, setSubtitle }}>
            {children}
        </SanctionTitleContext.Provider>
    );
};

export const useSanctionTitle = () => useContext(SanctionTitleContext);
