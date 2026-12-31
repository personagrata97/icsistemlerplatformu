'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, Component, FileCheck, Grid3X3 } from 'lucide-react';
import Bilesenler from '@/components/kontrol/Bilesenler';
import DegerlendirmeBaslatPenceresi from '@/components/kontrol/DegerlendirmeBaslatPenceresi';
import RiskHaritasi from '@/components/kontrol/RiskHaritasi';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import UnitBadge from '@/components/ui/UnitBadge';
import useDisaAktar from '@/hooks/useDisaAktar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import useUrlTab from '@/hooks/useUrlTab';
import { gunu, secenekler } from '@/lib/alanlar';
import { kontrolApi } from '@/lib/control-api';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { DEGERLENDIRME_ADI, type Degerlendirme } from '@/lib/kontrol';

export default function OzDegerlendirmeSayfasi() {
    const [sekme, setSekme] = useUrlTab(['units', 'map', 'components'] as const, 'units');
    return (
        <div className="space-y-6">
            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'units', label: 'Birim Değerlendirmeleri', icon: FileCheck }, { id: 'map', label: 'Risk Haritası', icon: Grid3X3 }, { id: 'components', label: 'İç Kontrol Bileşenleri', icon: Component }]}
            />
            {sekme === 'units' && <Suspense fallback={<LoadingState message="Öz değerlendirmeler yükleniyor..." />}><BirimDegerlendirmeleri /></Suspense>}
            {sekme === 'map' && <RiskHaritasi />}
            {sekme === 'components' && <Bilesenler />}
        </div>
    );
}

function BirimDegerlendirmeleri() {
    const router = useRouter();
    const adres = useSearchParams();
    const [baslatiliyor, setBaslatiliyor] = useState(false);
    const [donemler, setDonemler] = useState<string[]>([]);
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await kontrolApi.degerlendirmeler({ ...i, durum: suzgec.durum.join(','), donem: suzgec.donem.join(','), ...(suzgec.gecikme.length && { geciken: true }) });
            setDonemler(veri.donemler);
            return veri;
        },
        { ara: ['birim', 'donem'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Öz değerlendirmeler okunamadı.', suzgec: { durum: { secenekler: secenekler(DEGERLENDIRME_ADI), acilis: adres.get('durum')?.split(',') }, donem: { secenekler: secenekler(donemler) }, gecikme: { secenekler: secenekler(['Süresi Geçen']) } } },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (d: Degerlendirme) => router.push(`/control/rcsa/${d.id}`);
    const disaAktar = useDisaAktar('Birim Öz Değerlendirmeleri', liste.tumunuOku, d => ({
        Birim: d.department, Dönem: d.donem, Kontrol: d.kontrol, 'Etkin Bulunmayan': d.respondedAt ? d.etkinOlmayan : '-', 'Son Tarih': formatDate(d.sonTarih), Yanıtlayan: d.respondedBy?.displayName, 'Yanıt Tarihi': formatDateTime(d.respondedAt), Durum: DEGERLENDIRME_ADI[d.status],
    }));
    const bugun = gunu(new Date());

    return (
        <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Birimde" value={ozet?.birimde ?? '-'} icon={Clock} tone="warning" infoTooltip="Birimin doldurması beklenen değerlendirmeler" {...liste.kart('durum', ['BIRIMDE'])} />
                <StatCard title="Süresi Geçen" value={ozet?.geciken ?? '-'} icon={AlertTriangle} tone="danger" {...liste.kart('gecikme', ['Süresi Geçen'])} />
                <StatCard title="Onay Bekleyen" value={ozet?.onayBekleyen ?? '-'} icon={FileCheck} tone="warning" {...liste.kart('durum', ['YANITLANDI'])} />
                <StatCard title="Onaylanan" value={ozet?.onaylanan ?? '-'} icon={CheckCircle2} tone="success" {...liste.kart('durum', ['ONAYLANDI'])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} showExportButton onExportClick={disaAktar} showAddButton addButtonText="Değerlendirme Başlat" addYetki="CONTROL:ASSESSMENT_REVIEW" onAddClick={() => setBaslatiliyor(true)} />
            <DataTable<Degerlendirme>
                data={veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'department', header: 'Birim', grow: true, align: 'left', sortable: true, render: d => <UnitBadge name={d.department} /> },
                    { key: 'donem', header: 'Dönem', width: '190px', sortable: true },
                    { key: 'kontrol', header: 'Kontrol', width: '100px' },
                    { key: 'etkinOlmayan', header: 'Etkin Bulunmayan', width: '160px', render: d => (d.respondedAt ? d.etkinOlmayan : '-') },
                    {
                        key: 'sonTarih', header: 'Son Tarih', width: '130px', sortable: true, render: d => {
                            const gecti = d.status === 'BIRIMDE' && !!d.sonTarih && gunu(d.sonTarih) < bugun;
                            return <span className={gecti ? 'text-sm font-semibold text-red-700' : 'text-sm text-slate-600'}>{formatDate(d.sonTarih)}{gecti && <span className="block text-xs">Gecikti</span>}</span>;
                        },
                    },
                    { key: 'respondedAt', header: 'Yanıtlayan', width: '210px', render: d => (d.respondedAt ? <div className="whitespace-nowrap"><div className="text-sm text-slate-700">{d.respondedBy?.displayName}</div><div className="text-xs text-slate-500">{formatDateTime(d.respondedAt)}</div></div> : '-') },
                    { key: 'status', header: 'Durum', width: '150px', sortable: true, render: d => <StatusBadge value={DEGERLENDIRME_ADI[d.status]} /> },
                    { key: 'actions', render: d => <TableActions items={[{ islem: 'incele', onClick: () => ac(d) }]} /> },
                ]}
                emptyIcon={FileCheck} emptyTitle="Öz değerlendirme yok" emptyDescription="Birimlerden kendi kontrollerini değerlendirmelerini istediğinizde burada izlersiniz."
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="değerlendirme"
            />
            {baslatiliyor && <DegerlendirmeBaslatPenceresi onClose={() => setBaslatiliyor(false)} onBaslatildi={liste.yenile} />}
        </>
    );
}
