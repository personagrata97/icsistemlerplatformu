'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { useAuditTitle } from '@/context/AuditTitleContext';
import { ROLES } from '@/lib/auth-constants';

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
            allowedAdminRoles={ROLES.LOGS_ADMIN}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function AuditLogsPage() {
    return (
        <RequireRole allowedRoles={['GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'AUDIT_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <AuditLogsPageContent />
        </RequireRole>
    );
}
