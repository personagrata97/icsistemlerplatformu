import React, { useState } from 'react';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DashboardWidget from '@/components/ui/DashboardWidget';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import type { AuditableUnit } from '@/lib/audit-api';
import { RISK_PALETTE, type RiskLevel } from '@/lib/risk-colors';

const RISKLER = ['Yüksek', 'Orta', 'Düşük'] as const;
const KONTROLLER = ['Zayıf', 'Orta', 'Güçlü'] as const;
/** Doğal risk ile kontrol etkinliğinin birlikte verdiği artık risk */
const ARTIK_RISK: Record<string, Record<string, RiskLevel>> = {
    'Yüksek': { 'Zayıf': 'Kritik', 'Orta': 'Yüksek', 'Güçlü': 'Orta' },
    'Orta': { 'Zayıf': 'Yüksek', 'Orta': 'Orta', 'Güçlü': 'Düşük' },
    'Düşük': { 'Zayıf': 'Orta', 'Orta': 'Düşük', 'Güçlü': 'Düşük' },
};

/** Birimlerin doğal risk ve kontrol etkinliğine göre dağılımı; dolu hücre birimlerini listeler. */
export default function RiskHeatmap({ units, yol }: { units: AuditableUnit[]; yol?: string }) {
    const [secilen, setSecilen] = useState<{ dogal: string; kontrol: string } | null>(null);
    const birimler = (dogal: string, kontrol: string) => units.filter(u => u.inherentRisk === dogal && u.controlEffectiveness === kontrol);
    const eksik = units.filter(u => !ARTIK_RISK[u.inherentRisk ?? '']?.[u.controlEffectiveness ?? '']).length;
    const liste = secilen ? birimler(secilen.dogal, secilen.kontrol) : [];

    return (
        <DashboardWidget widgetType="heatmap" infoTooltip="Hücrenin rengi, doğal risk ile kontrol etkinliğinden çıkan artık riski gösterir" actionHref={yol} actionLabel={yol && 'Denetim Evreni'}>
            <div className="grid flex-1 grid-cols-[auto_repeat(3,minmax(0,1fr))] grid-rows-[repeat(3,minmax(72px,1fr))_auto_auto] gap-2 text-xs font-medium text-slate-500">
                {RISKLER.map(dogal => (
                    <React.Fragment key={dogal}>
                        <span className="self-center pr-1 text-right">{dogal}</span>
                        {KONTROLLER.map(kontrol => {
                            const sayi = birimler(dogal, kontrol).length, artik = ARTIK_RISK[dogal][kontrol];
                            return (
                                <button
                                    key={kontrol} type="button" disabled={!sayi} onClick={() => setSecilen({ dogal, kontrol })} aria-label={`Doğal risk ${dogal}, kontrol etkinliği ${kontrol}: ${sayi} birim`}
                                    className={`flex flex-col items-center justify-center rounded-lg border outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary ${RISK_PALETTE[artik].softBadge} ${sayi ? 'hover:shadow-md' : 'cursor-default opacity-60'}`}
                                >
                                    <span className="text-2xl font-bold tabular-nums">{sayi}</span>
                                    <span>{artik}</span>
                                </button>
                            );
                        })}
                    </React.Fragment>
                ))}
                <span />
                {KONTROLLER.map(k => <span key={k} className="text-center">{k}</span>)}
                <span className="col-span-4 text-center text-slate-600">Satırlar doğal riski, sütunlar kontrol etkinliğini gösterir.{eksik > 0 && ` Değerlendirilmeyen birim: ${eksik}.`}</span>
            </div>

            <Modal
                isOpen={!!secilen} onClose={() => setSecilen(null)} size="md" title="Hücredeki Birimler"
                altBaslik={secilen ? `Doğal risk ${secilen.dogal} · Kontrol etkinliği ${secilen.kontrol}` : undefined}
                footer={<ModalFooter onCancel={() => setSecilen(null)} />}
            >
                <div className="space-y-2">
                    {liste.map(u => <DashboardListItem key={u.id} href={`/audit/universe/${u.id}`} code={u.code} title={u.name} subtitle={u.type} />)}
                </div>
            </Modal>
        </DashboardWidget>
    );
}
