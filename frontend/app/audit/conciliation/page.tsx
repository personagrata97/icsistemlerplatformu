'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Scale, XCircle } from 'lucide-react';
import ItirazPenceresi from '@/components/audit/finding/ItirazPenceresi';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';
import { auditApi, type Itiraz } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ITIRAZ_DURUMU, itirazBekliyor } from '@/lib/finding-status';

const durumu = (i: Itiraz) => (itirazBekliyor(i.durum) ? 'BEKLEMEDE' : i.durum);

function Itirazlar() {
    const { showToast } = useToast();
    const [itirazlar, setItirazlar] = useState<Itiraz[]>();
    const [secili, setSecili] = useState<Itiraz | null>(null);
    const oku = useCallback(async () => {
        try {
            setItirazlar((await auditApi.getConciliationObjections({ page: 1, pageSize: 1000 })).items);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İtirazlar okunamadı.'), 'error');
            setItirazlar([]);
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const liste = useListe(itirazlar ?? [], {
        ara: { bulguNo: i => i.finding?.code, bulgu: i => i.finding?.title, birim: i => i.finding?.department, gerekce: i => i.itirazGerekce },
        suzgec: { durum: { deger: durumu, secenekler: secenekler({ BEKLEMEDE: ITIRAZ_DURUMU.BEKLEMEDE, KABUL_EDILDI: ITIRAZ_DURUMU.KABUL_EDILDI, REDDEDILDI: ITIRAZ_DURUMU.REDDEDILDI }) } },
        yenile: oku,
    });

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="bulgular" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam İtiraz" value={itirazlar?.length ?? '-'} icon={Scale} tone="info" {...liste.kart('durum', [])} />
                <StatCard title="Karar Bekleyen" value={liste.say('durum', ['BEKLEMEDE'])} icon={Clock} tone="warning" {...liste.kart('durum', ['BEKLEMEDE'])} />
                <StatCard title="Kabul Edilen" value={liste.say('durum', ['KABUL_EDILDI'])} icon={CheckCircle2} tone="success" {...liste.kart('durum', ['KABUL_EDILDI'])} />
                <StatCard title="Reddedilen" value={liste.say('durum', ['REDDEDILDI'])} icon={XCircle} tone="danger" {...liste.kart('durum', ['REDDEDILDI'])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} />
            {!itirazlar ? <LoadingState message="İtirazlar yükleniyor..." /> : (
                <DataTable
                    data={liste.satirlar} rowKey="id" paginated itemsPerPage={20} onRowClick={(i: Itiraz) => setSecili(i)} {...liste.tablo}
                    columns={[
                        { key: 'code', header: 'Bulgu No', type: 'code', sortValue: (i: Itiraz) => i.finding?.code, render: (i: Itiraz) => <CodeBadge code={i.finding?.code ?? '-'} /> },
                        { key: 'title', header: 'Bulgu', sortable: true, grow: true, sortValue: (i: Itiraz) => i.finding?.title, render: (i: Itiraz) => <span className="font-semibold text-slate-900">{i.finding?.title}</span> },
                        { key: 'department', header: 'Birim', sortable: true, sortValue: (i: Itiraz) => i.finding?.department, render: (i: Itiraz) => i.finding?.department },
                        { key: 'itirazEden', header: 'İtiraz Eden', width: '150px', sortable: true, sortValue: (i: Itiraz) => i.itirazEden?.displayName, render: (i: Itiraz) => i.itirazEden?.displayName },
                        { key: 'itirazTarihi', header: 'Tarih', type: 'datetime', sortable: true },
                        { key: 'durum', header: 'Durum', sortable: true, render: (i: Itiraz) => <StatusBadge value={ITIRAZ_DURUMU[i.durum] ?? i.durum} /> },
                        { key: 'actions', render: (i: Itiraz) => <TableActions items={[{ islem: itirazBekliyor(i.durum) ? 'degerlendir' : 'incele', onClick: () => setSecili(i) }]} /> },
                    ]}
                />
            )}
            {secili && (
                <ItirazPenceresi
                    itiraz={secili} bulgu={[secili.finding?.code, secili.finding?.title].filter(Boolean).join(' · ')}
                    onClose={() => setSecili(null)} onKaydedildi={() => { setSecili(null); oku(); }}
                />
            )}
        </div>
    );
}

export default function ItirazlarSayfasi() {
    return <Suspense fallback={<LoadingState message="İtirazlar yükleniyor..." />}><Itirazlar /></Suspense>;
}
