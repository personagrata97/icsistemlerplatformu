'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import RiskKabulFormuDugmesi from '@/components/risk-kabulu/RiskKabulFormuDugmesi';
import RiskKabuluBilgisi from '@/components/risk-kabulu/RiskKabuluBilgisi';
import RiskKabuluIslemleri from '@/components/risk-kabulu/RiskKabuluIslemleri';
import { useToast } from '@/components/Toast';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { RISK_KABULU_ADI, riskKabuluApi, type RiskKabuluDetayi, type RiskKabuluKaynagi } from '@/lib/risk-kabulu-api';

/** Bulgunun ya da eksikliğin risk kabulü talepleri. Talep yoksa yer kaplamaz. */
export default function KaydinRiskKabulleri({ kaynak, kayitId, surum, onDegisti }: { kaynak: RiskKabuluKaynagi; kayitId: string; surum: string; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [talepler, setTalepler] = useState<RiskKabuluDetayi[]>([]);
    const yukle = useCallback(() => riskKabuluApi.kaydin(kaynak, kayitId).then(setTalepler).catch(e => showToast(getUserErrorMessage(e, 'Risk kabulü talepleri okunamadı.'), 'error')), [kaynak, kayitId, showToast]);
    useEffect(() => { yukle(); }, [yukle, surum]);
    return (
        <>
            {talepler.map(k => (
                <SectionCard
                    key={k.id} title="Risk Kabulü" icon={<ShieldCheck />}
                    actions={<div className="flex flex-wrap items-center gap-2"><StatusBadge value={RISK_KABULU_ADI[k.durum]} /><RiskKabulFormuDugmesi id={k.id} portal={false} size="sm" />{k.islemler.length > 0 && <RiskKabuluIslemleri k={k} portal={false} onDegisti={() => { yukle(); onDegisti(); }} />}</div>}
                >
                    <RiskKabuluBilgisi k={k} />
                </SectionCard>
            ))}
        </>
    );
}
