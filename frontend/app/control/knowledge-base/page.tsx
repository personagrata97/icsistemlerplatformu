'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { usePageTitle } from '@/context/PageTitleContext';

const CONTROL_KB_TABS = [
    { id: 'IC_KONTROL', label: 'İç Kontrol ve Uyum Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'IC_KONTROL_SABLON', label: 'Kontrol Şablonları', icon: ClipboardList },
];

const CONTROL_MANAGE_ROLES = [
    'CONTROL_ADMIN',
    'CONTROL_MANAGER',
    'CONTROL_OFFICER',
    'KONTROL_YONETICISI',
    'KONTROL_UZMANI',
    'DENETCI',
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
            title="İç Kontrol Bilgi Bankası"
            subtitle="6361 Sayılı Kanun mevzuatı, kontrol rehberleri, iç prosedürler ve standart şablonlar"
            tabs={CONTROL_KB_TABS}
            defaultTab="IC_KONTROL"
            manageRoles={CONTROL_MANAGE_ROLES}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function ControlKnowledgeBasePage() {
    return (
        <RequireRole allowedRoles={['CONTROL_OFFICER', 'CONTROL_MANAGER', 'CONTROL_ADMIN', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'DENETCI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlKnowledgeBaseContent />
        </RequireRole>
    );
}
