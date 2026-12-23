'use client';

import React, { useCallback } from 'react';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { useRiskTitle } from '@/context/RiskTitleContext';

function RiskLogsPageContent() {
    const { setTitle, setSubtitle } = useRiskTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleLogsPage
            title="Sistem İz Kayıtları"
            subtitle="Risk Yönetimi platformu işlem günlükleri, değişiklik kayıtları ve zincir bütünlüğü"
            exportFilePrefix="Risk Yönetimi İşlem Kayıtları"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function RiskLogsPage() {
    return (
        <RiskLogsPageContent />
    );
}
