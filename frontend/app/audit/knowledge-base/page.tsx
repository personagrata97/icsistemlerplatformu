'use client';

import { ShieldCheck, Building2, Scale, ClipboardList } from 'lucide-react';
import ModuleKnowledgeBase, { type KnowledgeBaseTab } from '@/components/shared/ModuleKnowledgeBase';

const AUDIT_KB_TABS: KnowledgeBaseTab[] = [
    { id: 'TEFTIS_KURULU', label: 'Teftiş Kurulu Müdürlüğü', icon: ShieldCheck },
    { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
    { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale },
    { id: 'TEMPLATES', label: 'Denetim Şablonları', icon: ClipboardList },
];

export default function KnowledgeBasePage() {
    return <ModuleKnowledgeBase tabs={AUDIT_KB_TABS} />;
}
