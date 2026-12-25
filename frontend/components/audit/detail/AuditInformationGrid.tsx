'use client';

import React from 'react';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import ProgressBar from '@/components/ui/ProgressBar';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/format-utils';

interface AuditInformationGridProps {
    denetim: any;
    /** Planlanan iş günü */
    sure: number;
    gerceklesenSure: number;
}

const aralik = (ilk?: string | null, son?: string | null, acikUc = '') => (ilk ? `${formatDate(ilk)} - ${son ? formatDate(son) : acikUc}` : '');
const unvanli = (ad: string, unvan?: string | null) => (unvan ? `${ad} (${unvan})` : ad);

export default function AuditInformationGrid({ denetim, sure, gerceklesenSure }: AuditInformationGridProps) {
    const ekip = (denetim.team as Array<{ name: string; title?: string }>).map(u => unvanli(u.name, u.title)).join(', ');
    return (
        <DetailMetaGrid
            columns={4}
            items={[
                { label: 'Planlanan Tarih', value: aralik(denetim.plannedStartDate, denetim.plannedEndDate) },
                { label: 'Gerçekleşen Tarih', value: aralik(denetim.actualStartDate, denetim.actualEndDate, 'sürüyor') || 'Başlamadı' },
                { label: 'Süre', value: [sure ? `${sure} iş günü` : '', denetim.actualStartDate ? `${gerceklesenSure} iş günü gerçekleşti` : ''].filter(Boolean).join(', ') },
                { label: 'İlerleme', value: <ProgressBar value={denetim.progress ?? 0} /> },
                { label: 'Gözetim Sorumlusu', value: denetim.supervisor && unvanli(denetim.supervisor, denetim.supervisorUser?.title) },
                { label: 'Denetim Ekibi', value: ekip },
                { label: 'İncelenen Dönem', value: denetim.period },
                { label: 'Risk Seviyesi', value: denetim.riskLevel && <StatusBadge value={denetim.riskLevel} type="risk" size="sm" /> },
            ]}
        />
    );
}
