'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, ListChecks, MessageSquare } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { UYARI_DURUMU, UYARI_SEVIYESI, type RiskUyarisi } from '@/lib/risk-uyari';

const secenekler = (sozluk: Record<string, string>) => Object.entries(sozluk).map(([value, label]) => ({ value, label }));

export default function RiskAlertsPage() {
    const router = useRouter();
    const liste = useSunucuListesi(
        ({ suzgec, ...i }) => riskApi.getAlerts({ ...i, durum: suzgec.durum.join(','), seviye: suzgec.seviye.join(',') }),
        { sira: { sutun: 'tarih', yon: 'desc' }, suzgec: { durum: [] as string[], seviye: [] as string[] }, hata: 'Risk uyarıları okunamadı.' },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (u: RiskUyarisi) => router.push(`/risk/alerts/${u.uyari_id}`);

    return (
        <div className="space-y-6">
            <PageHeader title="Limit Aşımları ve Uyarılar" subtitle="Risk göstergelerindeki limit aşımları, birimlerin yanıtları ve aksiyonları" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Birime Atanacaklar" value={ozet?.yeni ?? '-'} icon={AlertTriangle} color="red" infoTooltip="Yeni oluşan, henüz bir birime atanmamış uyarılar" {...liste.kart('durum', ['OPEN'])} />
                <StatCard title="Yanıtı Beklenenler" value={ozet?.yanitBekleyen ?? '-'} icon={Clock} color="amber" infoTooltip="Birime atanmış, birimin yanıtı beklenen uyarılar" {...liste.kart('durum', ['ASSIGNED'])} />
                <StatCard title="Yanıtlananlar" value={ozet?.yanitlanan ?? '-'} icon={MessageSquare} color="blue" infoTooltip="Birimin yanıtladığı, değerlendirmenizi bekleyen uyarılar" {...liste.kart('durum', ['RESPONSE_SUBMITTED'])} />
                <StatCard title="Aksiyonu Sürenler" value={ozet?.aksiyonda ?? '-'} icon={ListChecks} color="purple" infoTooltip="Aksiyonları takip edilen uyarılar" {...liste.kart('durum', ['IN_ACTION'])} />
            </div>

            <PageToolbar
                searchPlaceholder="Gösterge, birim ya da sorumlu ara..."
                searchValue={liste.arama}
                onSearchChange={liste.setArama}
                filters={
                    <DataFilterPanel
                        data={[]} onClear={liste.temizle}
                        fields={[
                            { id: 'durum', label: 'Durum', accessor: () => null, value: liste.suzgec.durum, onChange: v => liste.suz('durum', v), staticOptions: secenekler(UYARI_DURUMU) },
                            { id: 'seviye', label: 'Risk Seviyesi', accessor: () => null, value: liste.suzgec.seviye, onChange: v => liste.suz('seviye', v), staticOptions: secenekler(UYARI_SEVIYESI) },
                        ]}
                    />
                }
                rightActions={<RefreshButton onClick={liste.yenile} />}
            />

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
                    { key: 'risk_seviyesi', header: 'Risk Seviyesi', width: '130px', sortable: true, render: u => <StatusBadge type="risk" value={u.risk_seviyesi} /> },
                    { key: 'durum', header: 'Durum', width: '190px', sortable: true, render: u => <StatusBadge value={UYARI_DURUMU[u.durum] ?? u.durum} /> },
                    { key: 'tarih', header: 'Oluşma Tarihi', width: '130px', sortable: true, render: u => <span className="text-xs text-slate-700 tabular-nums">{formatDate(u.tarih)}</span> },
                    { key: 'actions', header: 'İşlemler', width: '100px', align: 'center', render: u => <TableActions items={[{ islem: 'incele', onClick: () => ac(u) }]} /> },
                ]}
                emptyIcon={CheckCircle2}
                emptyTitle="Uyarı bulunamadı"
                emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan uyarı yok.' : 'Hesaplanan bir gösterge limitini aştığında uyarı burada listelenir.'}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="uyarı"
            />
        </div>
    );
}
