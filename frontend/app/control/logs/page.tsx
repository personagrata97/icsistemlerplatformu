'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { usePageTitle } from '@/context/PageTitleContext';
import { ROLES } from '@/lib/auth-constants';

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
            allowedAdminRoles={ROLES.CONTROL_MANAGER}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function ControlLogsPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_MANAGER', 'CONTROL_ADMIN', 'KONTROL_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlLogsPageContent />
        </RequireRole>
    );
}
