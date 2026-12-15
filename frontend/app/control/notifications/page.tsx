'use client';

import React, { useCallback } from 'react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleNotificationsPage from '@/components/shared/ModuleNotificationsPage';
import { usePageTitle } from '@/context/PageTitleContext';

function ControlNotificationsContent() {
    const { setTitle, setSubtitle } = usePageTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleNotificationsPage
            module="control"
            title="Bildirimler"
            subtitle="İç kontrol eksiklik uyarıları, KÖD onay talepleri ve sistem bildirimleri"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function ControlNotificationsPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_OFFICER', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'DENETCI', 'BIRIM_KULLANICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlNotificationsContent />
        </RequireRole>
    );
}
