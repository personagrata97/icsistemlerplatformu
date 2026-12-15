'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { useAuditTitle } from '@/context/AuditTitleContext';

const AUDIT_KB_TABS = [
    { id: 'TEFTIS_KURULU', label: 'Teftiş Kurulu Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'TEMPLATES', label: 'Denetim Şablonları', icon: ClipboardList },
];

const AUDIT_MANAGE_ROLES = [
    'KURUL_BASKANI',
    'TEFTIS_KURULU_BASKANI',
    'TEFTIS_KURULU_MUDURU',
    'AUDIT_ADMIN',
    'AUDIT_MANAGER',
    'AUDIT_SUPERVISOR',
    'AUDIT_INSPECTOR',
    'GOZETIM_SORUMLUSU',
    'MUFETTIS',
    'KIDEMLI_MUFETTIS',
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
            title="Sürekli Gelişim ve Bilgi Bankası"
            subtitle="Denetim rehberleri, metodolojiler, mevzuat ve kurumsal hafıza merkezi"
            tabs={AUDIT_KB_TABS}
            defaultTab="TEFTIS_KURULU"
            manageRoles={AUDIT_MANAGE_ROLES}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function KnowledgeBasePage() {
    return (
        <RequireRole allowedRoles={['MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'AUDIT_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <KnowledgeBasePageContent />
        </RequireRole>
    );
}
