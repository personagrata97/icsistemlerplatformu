'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleNotificationsPage from '@/components/shared/ModuleNotificationsPage';
import { useRiskTitle } from '@/context/RiskTitleContext';

function RiskNotificationsContent() {
    const { setTitle, setSubtitle } = useRiskTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleNotificationsPage
            module="risk"
            title="Bildirimler"
            subtitle="Risk limit aşımları, senaryo uyarıları ve aksiyon takip bildirimleri"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function RiskNotificationsPage() {
    return (
        <RequireRole allowedRoles={['RISK_ANALYST', 'RISK_MANAGER', 'RISK_ADMIN', 'RISK_UZMANI', 'RISK_YONETICISI', 'BIRIM_KULLANICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <RiskNotificationsContent />
        </RequireRole>
    );
}
