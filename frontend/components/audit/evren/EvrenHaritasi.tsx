'use client';

import React, { useState } from 'react';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DashboardWidget from '@/components/ui/DashboardWidget';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { DUZEYLER, ETKINLIKLER, type Duzey, type Etkinlik, type Evren } from '@/lib/evren';
import { RISK_PALETTE } from '@/lib/risk-colors';

/** Birimlerin doğal risk ve kontrol etkinliğine göre dağılımı; dolu hücre birimlerini listeler. */
export default function EvrenHaritasi({ evren, yol }: { evren: Evren; yol?: string }) {
    const [secilen, setSecilen] = useState<{ dogal: Duzey; etkinlik: Etkinlik } | null>(null);
    const aktif = evren.birimler.filter(b => b.status === 'Aktif');
    const birimler = (dogal: Duzey, etkinlik: Etkinlik) => aktif.filter(b => b.dogalDuzey === dogal && b.kontrolEtkinligi === etkinlik);
    const eksik = aktif.filter(b => !b.dogalDuzey).length;

    return (
        <DashboardWidget widgetType="heatmap" title="Risk Haritası" infoTooltip="Hücreler yaklaşık seviyeyi gösterir. Birimin asıl seviyesi risk puanından gelir" actionHref={yol} actionLabel={yol && 'Denetim Evreni'}>
            <div className="grid flex-1 grid-cols-[auto_repeat(3,minmax(0,1fr))] grid-rows-[repeat(3,minmax(72px,1fr))_auto] gap-2 text-xs text-slate-500">
                {[...DUZEYLER].reverse().map(dogal => (
                    <React.Fragment key={dogal}>
                        <span className="flex flex-col justify-center pr-1 text-right">{dogal === 'Yüksek' && <span className="font-semibold text-slate-700">Doğal Risk</span>}{dogal}</span>
                        {ETKINLIKLER.map(etkinlik => {
                            const sayi = birimler(dogal, etkinlik).length, seviye = evren.harita[dogal][etkinlik];
                            return (
                                <button
                                    key={etkinlik} type="button" disabled={!sayi} onClick={() => setSecilen({ dogal, etkinlik })} aria-label={`Doğal risk ${dogal}, kontrol etkinliği ${etkinlik}: ${sayi} birim`}
                                    className={`flex flex-col items-center justify-center rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-primary ${sayi ? `${RISK_PALETTE[seviye].softBadge} hover:ring-2 hover:ring-slate-400` : `${RISK_PALETTE[seviye].cardLight} cursor-default`}`}
                                >
                                    <span className="text-2xl font-bold tabular-nums">{sayi}</span>
                                    <span>{seviye}</span>
                                </button>
                            );
                        })}
                    </React.Fragment>
                ))}
                <span className="self-start pr-1 text-right font-semibold leading-tight text-slate-700">Kontrol<br />Etkinliği</span>
                {ETKINLIKLER.map(e => <span key={e} className="text-center">{e}</span>)}
            </div>
            {eksik > 0 && <p className="mt-3 text-center text-xs text-slate-500">{eksik} birimin riski henüz değerlendirilmedi.</p>}

            <Modal
                isOpen={!!secilen} onClose={() => setSecilen(null)} size="md" title="Birimler"
                altBaslik={secilen ? `Doğal risk ${secilen.dogal} · Kontrol etkinliği ${secilen.etkinlik}` : undefined}
                footer={<ModalFooter onCancel={() => setSecilen(null)} />}
            >
                <div className="space-y-2">
                    {secilen && birimler(secilen.dogal, secilen.etkinlik).map(b => <DashboardListItem key={b.id} href={`/audit/universe/${b.id}`} title={b.name} subtitle={b.type} rightContent={<StatusBadge type="risk" value={b.seviye} />} />)}
                </div>
            </Modal>
        </DashboardWidget>
    );
}
