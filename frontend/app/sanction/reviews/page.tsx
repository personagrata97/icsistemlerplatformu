'use client';

import React, { Suspense } from 'react';
import { ClipboardList, Users } from 'lucide-react';
import IncelemeListesi from '@/components/sanction/inceleme/IncelemeListesi';
import MusteriRiskleri from '@/components/sanction/inceleme/MusteriRiskleri';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useUrlTab from '@/hooks/useUrlTab';

export default function MusteriIncelemeleriSayfasi() {
    return <Suspense fallback={<LoadingState message="Müşteri incelemeleri yükleniyor..." />}><MusteriIncelemeleri /></Suspense>;
}

function MusteriIncelemeleri() {
    const [sekme, setSekme] = useUrlTab(['reviews', 'risks'] as const, 'reviews');
    return (
        <div className="space-y-6">
            <SegmentedTabs activeTab={sekme} onChange={s => setSekme(s as typeof sekme)} tabs={[{ id: 'reviews', label: 'İncelemeler', icon: ClipboardList }, { id: 'risks', label: 'Müşteri Riskleri', icon: Users }]} />
            {sekme === 'reviews' ? <IncelemeListesi /> : <MusteriRiskleri />}
        </div>
    );
}
