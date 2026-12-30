'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, FileText, History } from 'lucide-react';
import RiskKabulFormuDugmesi from '@/components/risk-kabulu/RiskKabulFormuDugmesi';
import RiskKabuluBilgisi from '@/components/risk-kabulu/RiskKabuluBilgisi';
import RiskKabuluIslemleri from '@/components/risk-kabulu/RiskKabuluIslemleri';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import CodeBadge from '@/components/ui/CodeBadge';
import { ErrorState } from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useAuth } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { useBirimEkrani } from '@/lib/birim-ekrani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { RISK_KABULU_ADI, RISK_KABULU_KAYNAGI, riskKabuluApi, type RiskKabuluDetayi, type RiskKabuluDurumu } from '@/lib/risk-kabulu-api';

/** Risk Yönetiminin ile birimin ve onaylayan yöneticinin açtığı talep sayfası */
export default function RiskKabuluSayfasi({ id, portal }: { id: string; portal: boolean }) {
    const { user } = useAuth();
    const { kok } = useBirimEkrani();
    const [k, setK] = useState<RiskKabuluDetayi | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const [sekme, setSekme] = useUrlTab(['request', 'record', 'history'] as const, 'request');
    const yukle = useCallback(async () => {
        try {
            setK(await riskKabuluApi.getir(id, portal));
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Risk kabulü okunamadı.'));
        }
    }, [id, portal]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(k?.kayitNo, k?.konu);

    if (hata) return <ErrorState message={hata} onRetry={yukle} />;
    if (!k) return <LoadingState message="Risk kabulü yükleniyor..." />;

    // Risk Yönetiminin kendi kaydında görüş adımı yoktur. Yarıda biten talepte ilerleme çizgisi yerine durum yazar.
    const adimlar: RiskKabuluDurumu[] = [...(k.durum === 'ONAYDA' && !k.gorus ? [] : ['GORUSTE' as const]), ...(k.durum === 'IADEDE' ? ['IADEDE' as const] : []), 'ONAYDA', 'KABUL'], sira = adimlar.indexOf(k.durum);
    const kendiBirimi = !!user?.birimler.includes(k.birim);
    return (
        <div className="kayit-karti space-y-6">
            {sira >= 0 && <WorkflowStepper steps={adimlar.map(a => RISK_KABULU_ADI[a])} currentIndex={sira} />}
            <div className={`flex flex-wrap justify-between items-start gap-4 ${sira >= 0 ? 'pt-5 border-t border-slate-100' : ''}`}>
                <div className="min-w-0 flex-1 basis-80 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        {k.kayitNo && <CodeBadge code={k.kayitNo} kopyala="Kayıt No" />}
                        <StatusBadge value={k.seviye} type="risk" />
                        <StatusBadge value={RISK_KABULU_ADI[k.durum]} />
                    </div>
                    <p className="text-xl font-bold text-slate-900">{k.konu}</p>
                    <p className="text-sm text-slate-600">{RISK_KABULU_KAYNAGI[k.kaynak]} · {k.birim}</p>
                    {portal && kendiBirimi && <KayitBaglantisi href={`${kok}/${k.kaynak}/${k.kayitId}`} ad={k.kaynak === 'TEFTIS' ? 'Bulguya git' : 'Eksikliğe git'} className="text-sm" />}
                </div>
                <div className="flex flex-wrap items-start gap-2"><RiskKabulFormuDugmesi id={k.id} portal={portal} />{k.islemler.length > 0 && <RiskKabuluIslemleri k={k} portal={portal} onDegisti={yukle} />}</div>
            </div>
            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'request', label: 'Talep', icon: ClipboardCheck }, { id: 'record', label: k.kaynak === 'TEFTIS' ? 'Bulgu' : 'Eksiklik', icon: FileText }, { id: 'history', label: 'Geçmiş', icon: History }]}
            />
            {sekme === 'request' && <RiskKabuluBilgisi k={k} />}
            {sekme === 'record' && <div className="space-y-5">{k.bolumler.map(b => <MetinBolumu key={b.baslik} baslik={b.baslik}>{b.metin}</MetinBolumu>)}</div>}
            {sekme === 'history' && <HistoryTimeline logs={k.history} emptyMessage="Bu talepte henüz bir işlem yapılmamış." />}
        </div>
    );
}
