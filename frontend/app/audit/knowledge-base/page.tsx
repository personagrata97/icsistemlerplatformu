'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { useAuditTitle } from '@/context/AuditTitleContext';

const AUDIT_KB_TABS = [
    { id: 'TEFTIS_KURULU', label: 'Teftiş Kurulu Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'TEMPLATES', label: 'Denetim Şablonları', icon: ClipboardList },
];

function KnowledgeBasePageContent() {
    const { setTitle, setSubtitle } = useAuditTitle();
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
            subtitle="Denetim rehberleri, metodolojiler, mevzuat ve kurumsal hafıza merkezi"
            tabs={AUDIT_KB_TABS}
            defaultTab="TEFTIS_KURULU"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function KnowledgeBasePage() {
    return (
        <KnowledgeBasePageContent />
    );
}
