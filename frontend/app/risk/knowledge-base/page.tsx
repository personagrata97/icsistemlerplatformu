'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import RequireRole from '@/components/auth/RequireRole';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { useRiskTitle } from '@/context/RiskTitleContext';

const RISK_KB_TABS = [
    { id: 'RISK_YONETIMI', label: 'Risk Yönetimi Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'RISK_SABLON', label: 'Risk Şablonları', icon: ClipboardList },
];

const RISK_MANAGE_ROLES = [
    'RISK_ADMIN',
    'RISK_MANAGER',
    'RISK_ANALYST',
    'RISK_YONETICISI',
    'RISK_YONETICI',
    'RISK_UZMANI',
];

function RiskKnowledgeBaseContent() {
    const { setTitle, setSubtitle } = useRiskTitle();
    const handleHeaderSync = useCallback(
        (t: string, s: string) => {
            setTitle(t);
            setSubtitle(s);
        },
        [setTitle, setSubtitle]
    );

    return (
        <ModuleKnowledgeBase
            title="Risk Yönetimi Bilgi Bankası"
            subtitle="6361 Sayılı Kanun risk mevzuatı, stres testi metodolojileri, limit politikaları ve şablonlar"
            tabs={RISK_KB_TABS}
            defaultTab="RISK_YONETIMI"
            manageRoles={RISK_MANAGE_ROLES}
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function RiskKnowledgeBasePage() {
    return (
        <RequireRole allowedRoles={['RISK_ANALYST', 'RISK_MANAGER', 'RISK_ADMIN', 'RISK_UZMANI', 'RISK_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <RiskKnowledgeBaseContent />
        </RequireRole>
    );
}
