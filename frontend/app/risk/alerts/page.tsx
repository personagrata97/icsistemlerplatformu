'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, ListChecks, MessageSquare } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { riskApi } from '@/lib/risk-api';
import { UYARI_DURUMU, UYARI_SEVIYESI, type RiskUyarisi } from '@/lib/risk-uyari';

export default function RiskAlertsPage() {
    return <Suspense fallback={<LoadingState message="Risk uyarıları yükleniyor..." />}><Uyarilar /></Suspense>;
}

function Uyarilar() {
    const acilis = useSearchParams().get('durum')?.split(',');
    const router = useRouter();
    const liste = useSunucuListesi(
        ({ suzgec, ...i }) => riskApi.getAlerts({ ...i, durum: suzgec.durum.join(','), seviye: suzgec.limitDurumu.join(',') }),
        { ara: ['gosterge', 'birim', 'sorumlu'], sira: { sutun: 'tarih', yon: 'desc' }, suzgec: { durum: { secenekler: secenekler(UYARI_DURUMU), acilis }, limitDurumu: { secenekler: secenekler(UYARI_SEVIYESI) } }, hata: 'Risk uyarıları okunamadı.' },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (u: RiskUyarisi) => router.push(`/risk/alerts/${u.uyari_id}`);

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <StatCard title="Birime Atanacaklar" value={ozet?.yeni ?? '-'} icon={AlertTriangle} tone="danger" infoTooltip="Yeni oluşan, henüz bir birime atanmamış uyarılar" {...liste.kart('durum', ['OPEN'])} />
                <StatCard title="Yanıtı Beklenenler" value={ozet?.yanitBekleyen ?? '-'} icon={Clock} tone="warning" infoTooltip="Birime atanmış, birimin yanıtı beklenen uyarılar" {...liste.kart('durum', ['ASSIGNED'])} />
                <StatCard title="Yanıtlananlar" value={ozet?.yanitlanan ?? '-'} icon={MessageSquare} infoTooltip="Birimin yanıtladığı, değerlendirmenizi bekleyen uyarılar" {...liste.kart('durum', ['RESPONSE_SUBMITTED'])} />
                <StatCard title="Aksiyonu Sürenler" value={ozet?.aksiyonda ?? '-'} icon={ListChecks} infoTooltip="Aksiyonları takip edilen uyarılar" {...liste.kart('durum', ['IN_ACTION'])} />
            </div>

            <PageToolbar cubuk={liste.cubuk} />

            <DataTable<RiskUyarisi>
                data={veri?.items ?? []}
                rowKey="uyari_id"
                onRowClick={ac}
                columns={[
                    {
                        key: 'gosterge', header: 'Uyarı', grow: true, align: 'left', sortable: false, render: u => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{u.mesaj ?? `${u.kpi.aciklama} limit aşımı`}</div>
                                {u.normaleDonme && u.durum !== 'CLOSED' && <Badge size="sm" variant="success" className="mt-1">Limitin içine döndü</Badge>}
                            </div>
                        ),
                    },
                    {
                        key: 'birimId', header: 'Birim', width: '180px', align: 'left', sortable: true, render: u => (u.birimId ? (
                            <div>
                                <div className="text-sm text-slate-700">{u.birimId}</div>
                                {u.atanan && <div className="text-xs text-slate-500">{u.atanan.displayName}</div>}
                            </div>
                        ) : <span className="text-sm text-slate-400">Atanmadı</span>),
                    },
                    { key: 'risk_seviyesi', header: 'Limit Durumu', width: '140px', sortable: true, render: u => <StatusBadge type="risk" value={u.risk_seviyesi} /> },
                    { key: 'durum', header: 'Durum', width: '190px', sortable: true, render: u => <StatusBadge value={UYARI_DURUMU[u.durum] ?? u.durum} /> },
                    { key: 'tarih', header: 'Oluşma Tarihi', width: '130px', sortable: true, type: 'date' },
                    { key: 'actions', render: u => <TableActions items={[{ islem: 'incele', onClick: () => ac(u) }]} /> },
                ]}
                emptyIcon={CheckCircle2}
                emptyTitle="Uyarı bulunamadı"
                emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan uyarı yok.' : 'Hesaplanan bir gösterge limitini aştığında uyarı burada listelenir.'}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="uyarı"
            />
        </div>
    );
}
