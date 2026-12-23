'use client';

import React, { useCallback } from 'react';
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
        <AuditNotificationsContent />
    );
}
