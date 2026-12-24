'use client';

import React from 'react';
import { Calendar } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import ZamanCizelgesi from '@/components/ui/ZamanCizelgesi';

interface AuditGanttChartProps {
    auditData: { plannedStartDate?: string | null; plannedEndDate?: string | null; actualStartDate?: string | null; actualEndDate?: string | null };
}

/** Denetimin planlanan ve gerçekleşen tarihleri */
export default function AuditGanttChart({ auditData: d }: AuditGanttChartProps) {
    if (!d.plannedStartDate || !d.plannedEndDate) return null;
    const bitis = d.actualEndDate ?? new Date();
    const gecikti = new Date(bitis).toISOString().slice(0, 10) > d.plannedEndDate.slice(0, 10);
    return (
        <SectionCard title="Denetim Takvimi" icon={<Calendar size={16} />}>
            <ZamanCizelgesi
                satirlar={[
                    { id: 'plan', ad: 'Planlanan', ilk: d.plannedStartDate, son: d.plannedEndDate },
                    { id: 'gerceklesen', ad: 'Gerçekleşen', bos: 'Başlamadı', ilk: d.actualStartDate, son: d.actualStartDate && bitis, ton: gecikti ? 'gecikme' : d.actualEndDate ? 'tamam' : 'suruyor' },
                ]}
            />
        </SectionCard>
    );
}
