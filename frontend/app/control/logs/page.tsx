'use client';

import React, { useCallback } from 'react';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { usePageTitle } from '@/context/PageTitleContext';

function ControlLogsPageContent() {
    const { setTitle, setSubtitle } = usePageTitle();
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
            subtitle="İç Kontrol ve Uyum platformu işlem günlükleri, değişiklik kayıtları ve zincir bütünlüğü"
            exportFilePrefix="İç Kontrol İşlem Kayıtları"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function ControlLogsPage() {
    return (
        <ControlLogsPageContent />
    );
}
