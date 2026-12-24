'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Gauge, ListChecks } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { gostergeDegeri } from '@/lib/risk-uyari';

interface Gosterge { kpi_kodu: string; kpi_adi: string; birim: string; deger: number | string | null; esik_deger?: number; risk_seviyesi: string; tarih?: string }

const SEVIYELER = [{ value: 'RED', label: 'Kritik' }, { value: 'YELLOW', label: 'Orta' }, { value: 'GREEN', label: 'Düşük' }];
const AGIRLIK: Record<string, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

export default function RiskDashboardPage() {
    const { showToast } = useToast();
    const [yukleniyor, setYukleniyor] = useState(true);
    const [gostergeler, setGostergeler] = useState<Gosterge[]>([]);
    const [acikUyari, setAcikUyari] = useState<number | null>(null);
    const [arama, setArama] = useState('');
    const [seviye, setSeviye] = useState<string[]>([]);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            const [kpiler, uyarilar] = await Promise.all([riskApi.getKpis(), riskApi.getAlerts({ page: 1, pageSize: 1 })]);
            setGostergeler([...kpiler].sort((a, b) => (AGIRLIK[a.risk_seviyesi] ?? 3) - (AGIRLIK[b.risk_seviyesi] ?? 3) || a.kpi_adi.localeCompare(b.kpi_adi, 'tr')));
            setAcikUyari(Object.values(uyarilar.ozet).reduce((t, n) => t + n, 0));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Risk göstergeleri okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const say = (s: string) => gostergeler.filter(g => g.risk_seviyesi === s).length;
    const kart = (s: string) => {
        const secili = seviye.length === 1 && seviye[0] === s;
        return { active: secili, onClick: () => setSeviye(secili ? [] : [s]) };
    };
    const sonHesap = gostergeler.flatMap(g => g.tarih ?? []).sort().pop();
    const aranan = arama.trim().toLocaleLowerCase('tr-TR');
    const gorunen = gostergeler.filter(g => (!seviye.length || seviye.includes(g.risk_seviyesi)) && g.kpi_adi.toLocaleLowerCase('tr-TR').includes(aranan));
    const temizle = () => { setArama(''); setSeviye([]); };

    return (
        <div className="space-y-6">
            <PageHeader title="Ana Panel" subtitle="Risk göstergelerinin son değerleri, limitleri ve açık uyarılar" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Kritik Göstergeler" value={say('RED')} icon={AlertTriangle} color="red" infoTooltip="Limitini aşan göstergeler" {...kart('RED')} />
                <StatCard title="Erken Uyarıdakiler" value={say('YELLOW')} icon={Gauge} color="amber" infoTooltip="Erken uyarı eşiğini geçen, limitini henüz aşmayan göstergeler" {...kart('YELLOW')} />
                <StatCard title="Açık Uyarılar" value={acikUyari ?? '-'} icon={ListChecks} color="purple" infoTooltip="Kapatılmamış limit aşımı uyarıları" href="/risk/alerts" />
                <StatCard title="Son Hesaplama" value={sonHesap ? formatDate(sonHesap) : '-'} icon={CalendarClock} color="emerald" infoTooltip="Göstergelerin en son hesaplandığı gün" />
            </div>

            <PageToolbar
                searchPlaceholder="Gösterge ara..."
                searchValue={arama}
                onSearchChange={setArama}
                filters={<DataFilterPanel data={[]} onClear={temizle} fields={[{ id: 'seviye', label: 'Risk Seviyesi', accessor: () => null, value: seviye, onChange: setSeviye, staticOptions: SEVIYELER }]} />}
                rightActions={<RefreshButton onClick={yukle} />}
            />

            <DataTable<Gosterge>
                loading={yukleniyor && gostergeler.length === 0}
                data={gorunen}
                rowKey="kpi_kodu"
                columns={[
                    { key: 'kpi_adi', header: 'Gösterge', grow: true, align: 'left', sortable: true, render: g => <span className="text-sm font-semibold text-slate-900">{g.kpi_adi}</span> },
                    { key: 'deger', header: 'Değer', width: '150px', sortable: false, render: g => <span className="text-sm font-semibold text-slate-900 tabular-nums">{g.deger === null ? '-' : gostergeDegeri(g.deger, g.birim)}</span> },
                    { key: 'esik_deger', header: 'Limit', width: '150px', sortable: false, render: g => <span className="text-sm text-slate-600 tabular-nums">{g.esik_deger === undefined ? '-' : gostergeDegeri(g.esik_deger, g.birim)}</span> },
                    { key: 'risk_seviyesi', header: 'Risk Seviyesi', width: '140px', sortable: false, render: g => <StatusBadge type="risk" value={g.risk_seviyesi} /> },
                    { key: 'tarih', header: 'Hesaplama', width: '130px', sortable: false, render: g => <span className="text-xs text-slate-700 tabular-nums">{formatDate(g.tarih)}</span> },
                ]}
                emptyIcon={Gauge}
                emptyTitle="Gösterge bulunamadı"
                emptyDescription={aranan || seviye.length ? 'Seçtiğiniz süzgece uyan gösterge yok.' : 'Risk verisi yüklenip hesaplama yapıldığında göstergeler burada listelenir.'}
                hasActiveFilters={Boolean(aranan) || seviye.length > 0}
                onClearFilters={temizle}
                paginated itemsPerPage={20} itemUnit="gösterge"
            />
        </div>
    );
}
