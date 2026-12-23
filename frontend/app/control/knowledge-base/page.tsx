'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { usePageTitle } from '@/context/PageTitleContext';

const CONTROL_KB_TABS = [
    { id: 'IC_KONTROL', label: 'İç Kontrol ve Uyum Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'IC_KONTROL_SABLON', label: 'Kontrol Şablonları', icon: ClipboardList },
];

function ControlKnowledgeBaseContent() {
    const { setTitle, setSubtitle } = usePageTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleKnowledgeBase
            title="Bilgi Bankası"
            subtitle="6361 Sayılı Kanun mevzuatı, kontrol rehberleri, iç prosedürler ve standart şablonlar"
            tabs={CONTROL_KB_TABS}
            defaultTab="IC_KONTROL"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function ControlKnowledgeBasePage() {
    return (
        <ControlKnowledgeBaseContent />
    );
}
