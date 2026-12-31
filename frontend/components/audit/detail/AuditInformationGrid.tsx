'use client';

import React from 'react';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import ProgressBar from '@/components/ui/ProgressBar';
import StatusBadge from '@/components/ui/StatusBadge';
import { denetimKapali } from '@/lib/denetim-durumu';
import { formatDate } from '@/lib/format-utils';

interface AuditInformationGridProps {
    denetim: any;
    /** Planlanan iş günü */
    sure: number;
    gerceklesenSure: number;
}

const aralik = (ilk?: string | null, son?: string | null, acikUc = '') => {
    if (!ilk) return '';
    const [bas, bitis] = [formatDate(ilk), son ? formatDate(son) : acikUc];
    return bas === bitis ? bas : `${bas} - ${bitis}`;
};
const unvanli = (ad: string, unvan?: string | null) => (unvan ? `${ad} (${unvan})` : ad);

export default function AuditInformationGrid({ denetim, sure, gerceklesenSure }: AuditInformationGridProps) {
    const ekip = (denetim.team as Array<{ name: string; title?: string }>).map(u => unvanli(u.name, u.title)).join(', ');
    return (
        <DetailMetaGrid
            columns={4}
            items={[
                { label: 'Planlanan Tarih', value: aralik(denetim.plannedStartDate, denetim.plannedEndDate) },
                { label: 'Gerçekleşen Tarih', value: aralik(denetim.actualStartDate, denetim.actualEndDate, 'sürüyor') || (denetimKapali(denetim.status) ? '' : 'Başlamadı') },
                { label: 'Süre', value: [sure ? `${sure} iş günü planlandı` : '', denetim.actualStartDate ? `${gerceklesenSure} iş günü ${denetim.actualEndDate ? 'sürdü' : 'geçti'}` : ''].filter(Boolean).join(', ') },
                { label: 'İlerleme', value: <ProgressBar value={denetim.progress ?? 0} /> },
                { label: 'Gözetim Sorumlusu', value: denetim.supervisor && unvanli(denetim.supervisor, denetim.supervisorUser?.title) },
                { label: 'Denetim Ekibi', value: ekip },
                { label: 'İncelenen Dönem', value: denetim.period },
                { label: 'Risk Seviyesi', value: denetim.riskLevel && <StatusBadge value={denetim.riskLevel} type="risk" size="sm" /> },
            ]}
        />
    );
}
