'use client';

import React from 'react';
import { Droplets, Landmark } from 'lucide-react';
import BilancoSekmesi from '@/components/risk/BilancoSekmesi';
import LikiditeSekmesi from '@/components/risk/LikiditeSekmesi';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useUrlTab from '@/hooks/useUrlTab';

const SEKMELER = ['likidite', 'bilanco'] as const;

export default function LikiditeSayfasi() {
    const [sekme, setSekme] = useUrlTab(SEKMELER, 'likidite');
    return (
        <div className="space-y-6">
            <SegmentedTabs activeTab={sekme} onChange={s => setSekme(s as (typeof SEKMELER)[number])} tabs={[{ id: 'likidite', label: 'Likidite', icon: Droplets }, { id: 'bilanco', label: 'Bilanço ve Öz Kaynak', icon: Landmark }]} />
            {sekme === 'likidite' ? <LikiditeSekmesi /> : <BilancoSekmesi />}
        </div>
    );
}
