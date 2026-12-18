'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleLogsPage from '@/components/shared/ModuleLogsPage';
import { useRiskTitle } from '@/context/RiskTitleContext';
import { ROLES } from '@/lib/auth-constants';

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
            allowedAdminRoles={ROLES.RISK_MANAGER}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function RiskLogsPage() {
    return (
        <RequireRole allowedRoles={['RISK_MANAGER', 'RISK_ADMIN', 'RISK_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <RiskLogsPageContent />
        </RequireRole>
    );
}
