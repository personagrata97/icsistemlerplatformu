'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { useOptionalPageTitle } from './PageTitleContext';

interface RiskTitleContextType {
    title: string;
    setTitle: (title: string) => void;
    subtitle?: string;
    setSubtitle: (subtitle?: string) => void;
}

const RiskTitleContext = createContext<RiskTitleContextType | undefined>(undefined);

export function RiskTitleProvider({ children }: { children: ReactNode }) {
    const parentPageTitle = useOptionalPageTitle();
    const [localTitle, setLocalTitle] = useState('Risk Paneli');
    const [localSubtitle, setLocalSubtitle] = useState<string | undefined>('Genel risk ısı haritası, yasal rasyolar ve stres testleri');

    const title = parentPageTitle ? parentPageTitle.title : localTitle;
    const setTitle = parentPageTitle ? parentPageTitle.setTitle : setLocalTitle;
    const subtitle = parentPageTitle ? parentPageTitle.subtitle : localSubtitle;
    const setSubtitle = parentPageTitle ? parentPageTitle.setSubtitle : setLocalSubtitle;

    return (
        <RiskTitleContext.Provider value={{ title, setTitle, subtitle, setSubtitle }}>
            {children}
        </RiskTitleContext.Provider>
    );
}

export function useRiskTitle() {
    const context = useContext(RiskTitleContext);
    if (context === undefined) {
        throw new Error('useRiskTitle must be used within a RiskTitleProvider');
    }
    return context;
}
