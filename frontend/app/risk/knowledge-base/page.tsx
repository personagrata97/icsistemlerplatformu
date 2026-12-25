'use client';

import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase, { type KnowledgeBaseTab } from '@/components/shared/ModuleKnowledgeBase';

const RISK_KB_TABS: KnowledgeBaseTab[] = [
    { id: 'RISK_YONETIMI', label: 'Risk Yönetimi Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'RISK_SABLON', label: 'Risk Şablonları', icon: ClipboardList },
];

export default function RiskKnowledgeBasePage() {
    return <ModuleKnowledgeBase tabs={RISK_KB_TABS} />;
}
