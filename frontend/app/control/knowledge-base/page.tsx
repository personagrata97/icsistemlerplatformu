'use client';

import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase, { type KnowledgeBaseTab } from '@/components/shared/ModuleKnowledgeBase';

const CONTROL_KB_TABS: KnowledgeBaseTab[] = [
    { id: 'IC_KONTROL', label: 'İç Kontrol ve Uyum Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'IC_KONTROL_SABLON', label: 'Kontrol Şablonları', icon: ClipboardList },
];

export default function ControlKnowledgeBasePage() {
    return <ModuleKnowledgeBase tabs={CONTROL_KB_TABS} />;
}
