'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, CalendarRange, CheckCircle, FileText } from 'lucide-react';
import PlanPenceresi from '@/components/audit/plan/PlanPenceresi';
import Alert from '@/components/ui/Alert';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import ProgressBar from '@/components/ui/ProgressBar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { PLAN, PLAN_TURU, planApi, type PlanListesi } from '@/lib/denetim-plani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';

type Plan = PlanListesi[number];
const secenek = (deger: string) => ({ value: deger, label: deger });
const buYil = new Date().getFullYear();
const oran = (p: Plan) => (p.status === PLAN.ONAYLANDI && p.kind === PLAN_TURU.YILLIK ? p.oran : null);

export default function PlanlarPage() {
    const router = useRouter();
    const { showToast } = useToast();
    const [planlar, setPlanlar] = useState<Plan[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [turler, setTurler] = useState<string[]>([]);
    const [durumlar, setDurumlar] = useState<string[]>([]);
    const [yeniAcik, setYeniAcik] = useState(false);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            setPlanlar(await planApi.liste());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetim planları okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const gorunen = useMemo(() => {
        const ara = arama.trim().toLocaleLowerCase('tr-TR');
        return planlar.filter(p => (!ara || `${p.title} ${p.hazirlayan ?? ''} ${p.decisionNo ?? ''}`.toLocaleLowerCase('tr-TR').includes(ara))
            && (!turler.length || turler.includes(p.kind)) && (!durumlar.length || durumlar.includes(p.status)));
    }, [planlar, arama, turler, durumlar]);

    const yillik = planlar.find(p => p.kind === PLAN_TURU.YILLIK && p.startYear === buYil && p.status === PLAN.ONAYLANDI);
    const sonYil = Math.max(buYil, ...planlar.filter(p => p.kind === PLAN_TURU.YILLIK).map(p => p.startYear));
    const temizle = () => { setArama(''); setTurler([]); setDurumlar([]); };

    return (
        <>
            <PageHeader title="Denetim Planı" subtitle="Yıllık ve çok yıllık denetim planları" />
            {!yukleniyor && !yillik && (
                <Alert className="mb-6" variant="warning" title={`${buYil} yılı için onaylı denetim planı yok`} description="Plan onaylandığında denetimler plandan açılır ve planın gerçekleşmesi burada izlenir." />
            )}
            {yillik && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <StatCard title={`${buYil} Planındaki Denetim`} value={yillik.planlanan} icon={<FileText size={20} />} tone="total" onClick={() => router.push(`/audit/plan/${yillik.id}`)} />
                    <StatCard title="Açılan" value={yillik.acilan} icon={<Activity size={20} />} tone="warning" />
                    <StatCard title="Tamamlanan" value={yillik.tamamlanan} icon={<CheckCircle size={20} />} tone="success" />
                    <StatCard title="Plan Gerçekleşmesi" value={yillik.oran === null ? '-' : `%${yillik.oran}`} icon={<CalendarRange size={20} />} tone="planned" infoTooltip="Plandaki denetimlerden tamamlananların payı. İptal edilen denetimler hesaba katılmaz." />
                </div>
            )}

            <PageToolbar
                searchPlaceholder="Plan adı, hazırlayan ya da karar no ara..."
                searchValue={arama}
                onSearchChange={setArama}
                onRefresh={yukle}
                showAddButton
                addYetki="AUDIT:PLAN_MANAGE"
                onAddClick={() => setYeniAcik(true)}
                addButtonText="Yeni Plan"
                showExportButton
                onExportClick={() => auditApi.exportToExcel(gorunen.map(p => ({
                    Plan: p.title, Tür: p.kind, Sürüm: p.versionNo, Durum: p.status, 'Denetim Sayısı': p.planlanan, 'Planlanan Gün': p.toplamGun, Tamamlanan: p.tamamlanan,
                    Gerçekleşme: oran(p) === null ? '-' : `%${oran(p)}`, Hazırlayan: p.hazirlayan ?? '-', 'Karar No': p.decisionNo ?? '-', 'Karar Tarihi': formatDate(p.decisionDate),
                })), 'Denetim Planları')}
                filters={
                    <DataFilterPanel
                        data={planlar} onClear={temizle}
                        fields={[
                            { id: 'kind', label: 'Plan Türü', accessor: 'kind', value: turler, onChange: setTurler, staticOptions: Object.values(PLAN_TURU).map(secenek) },
                            { id: 'status', label: 'Durum', accessor: 'status', value: durumlar, onChange: setDurumlar, staticOptions: Object.values(PLAN).map(secenek) },
                        ]}
                    />
                }
            />

            <DataTable<Plan>
                columns={[
                    {
                        key: 'title', header: 'Plan', grow: true, align: 'left', sortValue: p => `${p.startYear}-${p.versionNo}`,
                        render: p => (
                            <div className="text-left min-w-0">
                                <div className="cell-title">{p.title}</div>
                                <div className="cell-subtitle">{[p.kind, `Sürüm ${p.versionNo}`, p.hazirlayan && `Hazırlayan: ${p.hazirlayan}`].filter(Boolean).join(' · ')}</div>
                            </div>
                        ),
                    },
                    { key: 'planlanan', header: 'Denetim', type: 'number', width: '110px' },
                    { key: 'toplamGun', header: 'Planlanan Gün', type: 'number', width: '140px' },
                    { key: 'oran', header: 'Gerçekleşme', width: '170px', sortValue: oran, render: p => (oran(p) === null ? <span className="text-gray-300">-</span> : <ProgressBar value={oran(p)!} />) },
                    { key: 'decisionDate', header: 'Karar Tarihi', type: 'date', width: '140px' },
                    { key: 'status', header: 'Durum', type: 'status', width: '180px' },
                    { key: 'actions', header: 'İşlemler', width: '120px', render: p => <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/audit/plan/${p.id}`) }]} /> },
                ]}
                data={gorunen} loading={yukleniyor} rowKey="id" onRowClick={p => router.push(`/audit/plan/${p.id}`)}
                paginated itemsPerPage={10} itemUnit="plan" searchTerm={arama} onClearFilters={temizle}
                hasActiveFilters={!!arama || turler.length > 0 || durumlar.length > 0}
                emptyIcon={CalendarRange} emptyTitle="Denetim planı yok" emptyDescription="Yeni Plan ile yıllık ya da çok yıllık plan taslağı açabilirsiniz."
            />

            <PlanPenceresi isOpen={yeniAcik} onClose={() => setYeniAcik(false)} onKaydedildi={yukle} yil={planlar.some(p => p.kind === PLAN_TURU.YILLIK && p.startYear >= buYil) ? sonYil + 1 : buYil} />
        </>
    );
}
