'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleNotificationsPage from '@/components/shared/ModuleNotificationsPage';
import { useAuditTitle } from '@/context/AuditTitleContext';

function AuditNotificationsContent() {
    const { setTitle, setSubtitle } = useAuditTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleNotificationsPage
            module="audit"
            title="Bildirimler"
            subtitle="Teftiş Kurulu aksiyon uyarıları, onay talepleri ve sistem bildirimleri"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function NotificationsPage() {
    return (
        <RequireRole allowedRoles={['MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'AUDIT_ADMIN', 'BIRIM_KULLANICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <AuditNotificationsContent />
        </RequireRole>
    );
}
