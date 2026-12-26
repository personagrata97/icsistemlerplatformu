import React, { Suspense } from 'react';
import RiskKabuluSayfasi from '@/components/risk-kabulu/RiskKabuluSayfasi';
import LoadingState from '@/components/ui/LoadingState';

export default function RiskKabuluDetaySayfasi({ params }: { params: { id: string } }) {
    return <Suspense fallback={<LoadingState message="Risk kabulü yükleniyor..." />}><RiskKabuluSayfasi id={params.id} portal={false} /></Suspense>;
}
