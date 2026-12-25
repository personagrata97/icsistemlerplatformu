'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Grid3X3 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { PUAN_ADI, riskSeviyesi, type RiskNoktasi } from '@/lib/kontrol';
import { RISK_PALETTE } from '@/lib/risk-colors';

const BES = [1, 2, 3, 4, 5];
type Gorunum = 'once' | 'kalan';
type Hucre = { olasilik: number; etki: number };

/** Kontrollerin karşıladığı riskler: kontrol olmasaydı ve birimin son onaylı değerlendirmesindeki kalan hali */
export default function RiskHaritasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const [noktalar, setNoktalar] = useState<RiskNoktasi[] | null>(null);
    const [gorunum, setGorunum] = useState<Gorunum>('once');
    const [secili, setSecili] = useState<Hucre | null>(null);
    useEffect(() => { kontrolApi.riskHaritasi().then(setNoktalar).catch(e => { setNoktalar([]); showToast(getUserErrorMessage(e, 'Risk haritası okunamadı.'), 'error'); }); }, [showToast]);
    if (!noktalar) return <LoadingState message="Risk haritası yükleniyor..." />;

    const icinde = (n: RiskNoktasi, h: Hucre) => n[gorunum]?.olasilik === h.olasilik && n[gorunum]?.etki === h.etki;
    const yerlesen = noktalar.filter(n => n[gorunum]);
    const seviye = (h: Hucre | null) => (h ? <StatusBadge type="risk" value={riskSeviyesi(h.olasilik, h.etki)} /> : <span className="text-sm text-slate-400">Belirlenmedi</span>);
    const ayni = (h: Hucre) => secili?.olasilik === h.olasilik && secili.etki === h.etki;

    return (
        <div className="space-y-6">
            <SectionCard
                title="Risk Haritası" icon={<Grid3X3 />} subtitle={`${noktalar.length} kontrolden ${yerlesen.length} tanesi haritada`}
                actions={<SegmentedTabs activeTab={gorunum} onChange={g => { setGorunum(g as Gorunum); setSecili(null); }} tabs={[{ id: 'once', label: 'Kontrol Olmasaydı' }, { id: 'kalan', label: 'Kalan Risk' }]} />}
            >
                <div className="mx-auto grid max-w-3xl grid-cols-[4.5rem_repeat(5,minmax(0,1fr))] sm:grid-cols-[7rem_repeat(5,minmax(0,1fr))] gap-1.5">
                    {[...BES].reverse().map(olasilik => (
                        <React.Fragment key={olasilik}>
                            <div className="flex flex-col justify-center pr-2 text-right text-xs text-slate-500">{olasilik === 5 && <span className="font-semibold text-slate-700">Olasılık</span>}{PUAN_ADI[olasilik - 1]}</div>
                            {BES.map(etki => {
                                const h = { olasilik, etki }, sayi = yerlesen.filter(n => icinde(n, h)).length;
                                return (
                                    <div
                                        key={etki} role={sayi ? 'button' : undefined} tabIndex={sayi ? 0 : undefined} aria-pressed={sayi ? ayni(h) : undefined}
                                        aria-label={`Olasılık ${PUAN_ADI[olasilik - 1]}, etki ${PUAN_ADI[etki - 1]}: ${sayi} kontrol`}
                                        onClick={() => sayi && setSecili(ayni(h) ? null : h)} onKeyDown={e => { if (sayi && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSecili(ayni(h) ? null : h); } }}
                                        className={`flex h-12 sm:h-14 items-center justify-center rounded-lg border text-base font-bold tabular-nums ${sayi ? RISK_PALETTE[riskSeviyesi(olasilik, etki)].softBadge : RISK_PALETTE[riskSeviyesi(olasilik, etki)].cardLight} ${sayi ? 'cursor-pointer hover:ring-2 hover:ring-slate-400' : ''} ${ayni(h) ? 'ring-2 ring-slate-700' : ''}`}
                                    >
                                        {sayi || ''}
                                    </div>
                                );
                            })}
                        </React.Fragment>
                    ))}
                    <div className="pr-2 pt-1 text-right text-xs font-semibold text-slate-700">Etki</div>
                    {BES.map(etki => <div key={etki} className="pt-1 text-center text-2xs sm:text-xs text-slate-500">{PUAN_ADI[etki - 1]}</div>)}
                </div>
            </SectionCard>
            <DataTable<RiskNoktasi>
                data={secili ? noktalar.filter(n => icinde(n, secili)) : noktalar} rowKey="id" onRowClick={n => router.push(`/control/inventory/${n.id}`)} paginated itemsPerPage={10} itemUnit="kontrol"
                hasActiveFilters={!!secili} onClearFilters={() => setSecili(null)}
                columns={[
                    { key: 'code', header: 'Kontrol Kodu', type: 'code', width: '140px' },
                    {
                        key: 'riskTitle', header: 'Risk', grow: true, align: 'left', render: n => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900">{n.riskTitle ?? '-'}</div>
                                <div className="text-xs font-normal text-slate-500 mt-0.5">{n.title}</div>
                            </div>
                        ),
                    },
                    { key: 'department', header: 'Birim', width: '180px', align: 'left' },
                    { key: 'once', header: 'Kontrol Olmasaydı', width: '170px', sortValue: n => (n.once ? n.once.olasilik * n.once.etki : 0), render: n => seviye(n.once) },
                    { key: 'kalan', header: 'Kalan Risk', width: '150px', sortValue: n => (n.kalan ? n.kalan.olasilik * n.kalan.etki : 0), render: n => <div>{seviye(n.kalan)}{n.kalan && <div className="text-xs text-slate-500 mt-1">{n.kalan.donem}</div>}</div> },
                    { key: 'actions', render: n => <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/control/inventory/${n.id}`) }]} /> },
                ]}
                emptyIcon={Grid3X3} emptyTitle="Yürürlükte kontrol yok"
            />
        </div>
    );
}
