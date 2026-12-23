'use client';

import React, { useCallback } from 'react';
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
        <SanctionNotificationsContent />
    );
}
