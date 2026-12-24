import React, { useState } from 'react';
import { Target, Activity, List, FileText, Download, Scale, Send } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import Button from '@/components/ui/Button';
import {
    exportAssignmentLetterPDF,
    exportOpeningScopeLetterPDF,
} from '@/lib/audit-official-letters';

interface AuditPlanningTabProps {
    auditData: any;
    staffList?: any[];
    onOpenOfficialLetter?: (type: 'ASSIGNMENT_LETTER' | 'OPENING_SCOPE_LETTER') => void;
}

export default function AuditPlanningTab({
    auditData,
    staffList = [],
    onOpenOfficialLetter,
}: AuditPlanningTabProps) {
    const [generating, setGenerating] = useState<'ASSIGNMENT' | 'OPENING_SCOPE' | null>(null);

    if (!auditData) return null;

    const handleDownloadPdf = async (kind: 'ASSIGNMENT' | 'OPENING_SCOPE') => {
        setGenerating(kind);
        try {
            if (kind === 'ASSIGNMENT') {
                await exportAssignmentLetterPDF(auditData, staffList);
            } else {
                await exportOpeningScopeLetterPDF(auditData, staffList);
            }
        } finally {
            setGenerating(null);
        }
    };

    return (
        <div className="flex flex-col gap-5">
            <SectionCard
                title="Görevlendirme ve Başlangıç Belgeleri"
                subtitle="Görevlendirme yazısı denetim ekibine, başlangıç ve kapsam yazısı denetlenen birime gönderilir."
                icon={<FileText />}
                actions={(
                    <>
                        <Button variant="secondary" size="sm" isLoading={generating === 'ASSIGNMENT'} leftIcon={<Download size={14} />} onClick={() => handleDownloadPdf('ASSIGNMENT')}>
                            Görevlendirme Yazısı (PDF)
                        </Button>
                        <Button variant="secondary" size="sm" isLoading={generating === 'OPENING_SCOPE'} leftIcon={<Download size={14} />} onClick={() => handleDownloadPdf('OPENING_SCOPE')}>
                            Başlangıç ve Kapsam Yazısı (PDF)
                        </Button>
                        {onOpenOfficialLetter && (
                            <Button size="sm" yetki="AUDIT:EDIT" leftIcon={<Send size={14} />} onClick={() => onOpenOfficialLetter('OPENING_SCOPE_LETTER')}>Birime Gönder</Button>
                        )}
                    </>
                )}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {([
                    ['Amaç', auditData.objective, <Target key="amac" />], ['Kapsam', auditData.scope, <List key="kapsam" />],
                    ['Yöntem', auditData.methodology, <Activity key="yontem" />], ['Ölçütler', auditData.criteria, <Scale key="olcut" />],
                ] as const).map(([baslik, metin, simge]) => (
                    <SectionCard key={baslik} title={baslik} icon={simge}>
                        <p className={`text-sm whitespace-pre-wrap ${metin ? 'text-slate-700' : 'text-slate-400'}`}>{metin || 'Belirtilmedi'}</p>
                    </SectionCard>
                ))}
            </div>
        </div>
    );
}
