import React from 'react';
import { Target, Activity, List, FileText, Scale } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import Button from '@/components/ui/Button';

interface AuditPlanningTabProps {
    auditData: any;
    /** Yazı penceresini hazır metniyle açar; verilmezse yazı hazırlanamaz */
    onYaziHazirla?: (tur: 'ASSIGNMENT_LETTER' | 'OPENING_SCOPE_LETTER') => void;
}

export default function AuditPlanningTab({ auditData, onYaziHazirla }: AuditPlanningTabProps) {
    if (!auditData) return null;

    return (
        <div className="flex flex-col gap-5">
            <SectionCard
                title="Görevlendirme ve Başlangıç Belgeleri"
                subtitle="Görevlendirme yazısı denetim ekibi, başlangıç ve kapsam mektubu denetlenen birim için hazırlanır; kayıtları İletişim sekmesindedir."
                icon={<FileText />}
                actions={onYaziHazirla && (
                    <>
                        <Button variant="secondary" size="sm" yetki="AUDIT:EDIT" onClick={() => onYaziHazirla('ASSIGNMENT_LETTER')}>Görevlendirme Yazısı</Button>
                        <Button variant="secondary" size="sm" yetki="AUDIT:EDIT" onClick={() => onYaziHazirla('OPENING_SCOPE_LETTER')}>Başlangıç ve Kapsam Mektubu</Button>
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
