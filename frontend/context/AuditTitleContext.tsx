'use client';

import React, { createContext, useContext, useState } from 'react';
import { useOptionalPageTitle } from './PageTitleContext';
import { useAuth } from './AuthContext';
import { isAuditManagerRole } from '@/lib/permissions-map';

interface AuditTitleContextType {
    title: string;
    setTitle: (title: string) => void;
    subtitle?: string;
    setSubtitle: (subtitle: string | undefined) => void;
    trashCount: number;
    refreshTrashCount: () => Promise<void>;
}

const AuditTitleContext = createContext<AuditTitleContextType | undefined>(undefined);

export function AuditTitleProvider({ children }: { children: React.ReactNode }) {
    const parentPageTitle = useOptionalPageTitle();
    const { hasRole, isAuthenticated } = useAuth();
    const canViewTrash = isAuthenticated && isAuditManagerRole(hasRole);
    const [localTitle, setLocalTitle] = useState('Genel Bakış');
    const [localSubtitle, setLocalSubtitle] = useState<string | undefined>(undefined);
    const [trashCount, setTrashCount] = useState(0);

    const title = parentPageTitle ? parentPageTitle.title : localTitle;
    const setTitle = parentPageTitle ? parentPageTitle.setTitle : setLocalTitle;
    const subtitle = parentPageTitle ? parentPageTitle.subtitle : localSubtitle;
    const setSubtitle = parentPageTitle ? parentPageTitle.setSubtitle : setLocalSubtitle;

    const refreshTrashCount = async () => {
        if (typeof window === 'undefined' || !canViewTrash) {
            setTrashCount(0);
            return;
        }
        const token = localStorage.getItem('access_token');
        if (!token || !window.location.pathname.startsWith('/audit')) return;

        try {
            const { auditApi } = await import('@/lib/audit-api');
            const [audits, findings] = await Promise.all([
                auditApi.getDeletedAudits().catch(() => []),
                auditApi.getDeletedFindings().catch(() => [])
            ]);

            const validAudits = Array.isArray(audits) ? audits : [];
            const validFindings = Array.isArray(findings) ? findings : [];

            setTrashCount(validAudits.length + validFindings.length);
        } catch (error) {
            console.error('Failed to refresh trash count:', error);
        }
    };

    React.useEffect(() => {
        if (canViewTrash) {
            refreshTrashCount();
        } else {
            setTrashCount(0);
        }
    }, [canViewTrash]);

    return (
        <AuditTitleContext.Provider value={{ title, setTitle, subtitle, setSubtitle, trashCount, refreshTrashCount }}>
            {children}
        </AuditTitleContext.Provider>
    );
}

export function useAuditTitle() {
    const context = useContext(AuditTitleContext);
    if (context === undefined) {
        throw new Error('useAuditTitle must be used within an AuditTitleProvider');
    }
    return context;
}
