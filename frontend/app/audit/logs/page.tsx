'use client';

import React, { useCallback } from 'react';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { useAuditTitle } from '@/context/AuditTitleContext';

function AuditLogsPageContent() {
    const { setTitle, setSubtitle } = useAuditTitle();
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
            subtitle="Teftiş Kurulu platformu işlem günlükleri, değişiklik kayıtları ve zincir bütünlüğü"
            exportFilePrefix="Teftiş İşlem Kayıtları"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function AuditLogsPage() {
    return (
        <AuditLogsPageContent />
    );
}
