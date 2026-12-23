'use client';

import React, { useCallback } from 'react';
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
        <RiskNotificationsContent />
    );
}
