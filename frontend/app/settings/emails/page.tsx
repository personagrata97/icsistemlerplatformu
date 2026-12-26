'use client';

import { Suspense } from 'react';
import { FileText, PlugZap, Send } from 'lucide-react';
import EpostaBaglantisi from '@/components/settings/eposta/EpostaBaglantisi';
import EpostaMetinleri from '@/components/settings/eposta/EpostaMetinleri';
import GidenEpostalar from '@/components/settings/eposta/GidenEpostalar';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { useAuth } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';

export default function EpostalarSayfasi() {
    return <Suspense fallback={<LoadingState message="E-postalar yükleniyor..." />}><Epostalar /></Suspense>;
}

function Epostalar() {
    const yonetici = useAuth().yetkili('ADMIN:PARAM_EDIT');
    const [sekme, setSekme] = useUrlTab(yonetici ? (['metinler', 'giden', 'baglanti'] as const) : (['metinler', 'giden'] as const), 'metinler');
    return (
        <div className="space-y-5">
            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'metinler', label: 'Metinler', icon: FileText }, { id: 'giden', label: 'Gönderilenler', icon: Send }, ...(yonetici ? [{ id: 'baglanti', label: 'Bağlantı', icon: PlugZap }] : [])]}
            />
            {sekme === 'metinler' ? <EpostaMetinleri /> : sekme === 'giden' ? <GidenEpostalar /> : <EpostaBaglantisi />}
        </div>
    );
}
