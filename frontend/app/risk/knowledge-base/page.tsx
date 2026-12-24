'use client';

import React, { useCallback } from 'react';
import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase from '@/components/shared/ModuleKnowledgeBase';
import { useRiskTitle } from '@/context/RiskTitleContext';

const RISK_KB_TABS = [
    { id: 'RISK_YONETIMI', label: 'Risk Yönetimi Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'RISK_SABLON', label: 'Risk Şablonları', icon: ClipboardList },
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
            title="Bilgi Bankası"
            subtitle="Mevzuat, limit politikaları, yöntem belgeleri ve şablonlar"
            tabs={RISK_KB_TABS}
            defaultTab="RISK_YONETIMI"
            onHeaderSync={handleHeaderSync}
        />
    );
}

export default function RiskKnowledgeBasePage() {
    return (
        <RiskKnowledgeBaseContent />
    );
}
