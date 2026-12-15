'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleNotificationsPage from '@/components/shared/ModuleNotificationsPage';
import { useSanctionTitle } from '@/context/SanctionTitleContext';

function SanctionNotificationsContent() {
    const { setTitle, setSubtitle } = useSanctionTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleNotificationsPage
            module="sanction"
            title="Bildirimler"
            subtitle="Yaptırım tarama eşleşmeleri, EDD onay talepleri ve MASAK uyum bildirimleri"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function SanctionNotificationsPage() {
    return (
        <RequireRole allowedRoles={['SANCTION_ADMIN', 'COMPLIANCE_ADMIN', 'SANCTION_OFFICER', 'COMPLIANCE_OFFICER', 'MASAK_OFFICER', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'ADMIN', 'SUPER_ADMIN']}>
            <SanctionNotificationsContent />
        </RequireRole>
    );
}
