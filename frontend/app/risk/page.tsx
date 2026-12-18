'use client';
import { formatDate } from '@/lib/format-utils';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';

import React, { useState, useEffect, useCallback } from 'react';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import SectionCard from '@/components/ui/SectionCard';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { AlertTriangle, ShieldAlert, TrendingUp, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { TERMS } from '@/lib/terminology';
import { riskApi } from '@/lib/risk-api';

interface RiskKpiRow {
    id: string;
    kod: string;
    ad: string;
    seviye: 'KIRMIZI' | 'SARI' | 'YESIL';
    mevcutDeger: string;
    esikDeger: string;
    birim: string;
    sonYukleme: string;
}

function normalizeLevel(raw: string | undefined): 'KIRMIZI' | 'SARI' | 'YESIL' {
    const up = String(raw || '').toUpperCase();
    if (up === 'RED' || up === 'KIRMIZI' || up === 'KRITIK') return 'KIRMIZI';
    if (up === 'YELLOW' || up === 'SARI' || up === 'YUKSEK' || up === 'ORTA') return 'SARI';
    return 'YESIL';
}

function RiskDashboardPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [levelFilter, setLevelFilter] = useState<string[]>([]);
    const [kpiAlerts, setKpiAlerts] = useState<RiskKpiRow[]>([]);
    const [openAlertCount, setOpenAlertCount] = useState(0);
    const [lastUpdated, setLastUpdated] = useState<string>('-');

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        try {
            const [kpisRaw, alertsRaw] = await Promise.all([
                riskApi.getKpis(),
                riskApi.getAlerts({ page: 1, pageSize: 100 }),
            ]);

            const kpis = Array.isArray(kpisRaw) ? kpisRaw : [];
            const alerts = Array.isArray(alertsRaw) ? alertsRaw : (alertsRaw?.items || []);

            const mapped: RiskKpiRow[] = kpis.map((k: any, idx: number) => ({
                id: k.kpi_kodu || `KPI-${idx}`,
                kod: k.kpi_kodu || '-',
                ad: k.kpi_adi || k.kpi_kodu || 'Risk Göstergesi',
                seviye: normalizeLevel(k.risk_seviyesi),
                mevcutDeger: k.deger !== undefined && k.deger !== null ? String(k.deger) : '-',
                esikDeger: k.esik_deger || '-',
                birim: k.sorumlu_birim || 'Risk Yönetimi Müdürlüğü',
                sonYukleme: k.tarih || new Date().toISOString(),
            }));

            setKpiAlerts(mapped);
            setOpenAlertCount(alerts.filter((a: any) => a.durum !== 'CLOSED').length);

            const latestDate = mapped
                .map((m) => m.sonYukleme)
                .filter(Boolean)
                .sort()
                .pop();
            if (latestDate) {
                const d = new Date(latestDate);
                setLastUpdated(formatDate(d));
            } else {
                setLastUpdated('-');
            }
        } catch (error: any) {
            showToast(error?.message || 'Risk göstergeleri yüklenemedi.', 'error');
            setKpiAlerts([]);
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const filteredKpis = kpiAlerts.filter((k) => {
        if (levelFilter.length > 0 && !levelFilter.includes(k.seviye)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !k.ad.toLocaleLowerCase('tr-TR').includes(q) && !k.kod.toLocaleLowerCase('tr-TR').includes(q)) return false;
        return true;
    });

    const redCount = kpiAlerts.filter((k) => k.seviye === 'KIRMIZI').length;
    const yellowCount = kpiAlerts.filter((k) => k.seviye === 'SARI').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Risk Yönetimi Paneli" subtitle="Genel risk ısı haritası, yasal rasyolar, KRI izleme ve stres testleri" />
            <SectionCard
                title={`${TERMS.riskModule} - Risk İzleme ve Erken Uyarı Paneli`}
                subtitle={TERMS.riskModuleDescription}
                icon={<ShieldAlert size={16} />}
                compact
                actions={
                    <span className="px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg text-xs font-semibold border border-blue-200">
                        Mevzuat Uyumlu Risk Paneli
                    </span>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Kırmızı KPI Sayısı (Aşım)"
                    value={redCount}
                    icon={AlertTriangle}
                    color="red"
                    infoTooltip="Kritik risk eşiğini aşmış mevzuat ve operasyonel uyarılardır"
                    active={levelFilter.length === 1 && levelFilter[0] === 'KIRMIZI'}
                    onClick={() => setLevelFilter(levelFilter.length === 1 && levelFilter[0] === 'KIRMIZI' ? [] : ['KIRMIZI'])}
                />
                <StatCard
                    title="Sarı KPI Sayısı (Erken Uyarı)"
                    value={yellowCount}
                    icon={ShieldAlert}
                    color="amber"
                    infoTooltip="Kritik eşiğe yaklaşan izleme uyarısı verilen metrikler"
                    active={levelFilter.length === 1 && levelFilter[0] === 'SARI'}
                    onClick={() => setLevelFilter(levelFilter.length === 1 && levelFilter[0] === 'SARI' ? [] : ['SARI'])}
                />
                <StatCard
                    title="Açık Limit Aşımı Uyarıları"
                    value={openAlertCount}
                    icon={TrendingUp}
                    color="purple"
                    infoTooltip="Aktif takip ve aksiyon sürecindeki risk limit ihlalleri"
                    href="/risk/alerts"
                />
                <StatCard
                    title="Son Hesaplama Tarihi"
                    value={lastUpdated}
                    icon={RefreshCw}
                    color="emerald"
                    infoTooltip="Risk göstergelerinin en son hesaplama zamanı"
                    active={levelFilter.length === 0}
                    onClick={() => setLevelFilter([])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="KPI kodu veya adı ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadDashboard}
                filters={
                    <DataFilterPanel
                        data={kpiAlerts}
                        onClear={() => setLevelFilter([])}
                        fields={[
                            {
                                id: 'seviye',
                                label: 'KPI Risk Seviyesi',
                                accessor: 'seviye',
                                value: levelFilter,
                                onChange: setLevelFilter,
                                baseOptions: [
                                    { value: 'KIRMIZI', label: 'Kırmızı Seviye (Aşım)' },
                                    { value: 'SARI', label: 'Sarı Seviye (Erken Uyarı)' },
                                    { value: 'YESIL', label: 'Yeşil Seviye (Sağlıklı)' },
                                ],
                                labelMap: {
                                    KIRMIZI: 'Kırmızı Seviye (Aşım)',
                                    SARI: 'Sarı Seviye (Erken Uyarı)',
                                    YESIL: 'Yeşil Seviye (Sağlıklı)',
                                },
                            },
                        ]}
                    />
                }
            />

            <DataTable
                loading={loading}
                columns={[
                    {
                        key: 'kod',
                        header: 'KPI Kodu',
                        width: '160px',
                        render: (item: RiskKpiRow) => (
                            <code className="tabular-nums text-xs font-bold text-slate-800 bg-slate-100 px-2 py-1 rounded">
                                {item.kod}
                            </code>
                        ),
                    },
                    {
                        key: 'ad',
                        header: 'Risk Göstergesi ve Birim',
                        sortable: true,
                        render: (item: RiskKpiRow) => (
                            <div>
                                <div className="font-bold text-gray-900">{item.ad}</div>
                                <div className="text-[11px] text-gray-500 mt-0.5">Sorumlu Birim: {item.birim}</div>
                            </div>
                        ),
                    },
                    {
                        key: 'mevcutDeger',
                        header: 'Mevcut / Eşik',
                        width: '180px',
                        render: (item: RiskKpiRow) => (
                            <div className="text-xs tabular-nums">
                                <span className={`font-bold ${item.seviye === 'KIRMIZI' ? 'text-red-700' : item.seviye === 'SARI' ? 'text-amber-700' : 'text-emerald-700'}`}>
                                    {item.mevcutDeger}
                                </span>{' '}
                                / <span className="text-gray-400">{item.esikDeger}</span>
                            </div>
                        ),
                    },
                    {
                        key: 'seviye',
                        header: 'Seviye',
                        width: '130px',
                        render: (item: RiskKpiRow) => (
                            <StatusBadge
                                value={item.seviye === 'KIRMIZI' ? 'Kritik' : item.seviye === 'SARI' ? 'Yüksek' : 'Düşük'}
                                type="risk"
/>
                        ),
                    },
                    {
                        key: 'sonYukleme',
                        header: 'Son Veri',
                        width: '130px',
                        render: (item: RiskKpiRow) => (
                            <DateDisplay date={item.sonYukleme} className="text-xs text-gray-500" />
                        ),
                    },
                ]}
                data={filteredKpis}
                searchTerm={searchTerm}
                onClearFilters={() => { setSearchTerm(''); setLevelFilter([]); }}
                rowKey="id"
                paginated
                itemsPerPage={10}
            />
        </div>
    );
}

export default function RiskDashboardPage() {
    return (
        <RequireRole allowedRoles={['RISK_UZMANI', 'RISK_YONETICISI', 'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <RiskDashboardPageContent />
        </RequireRole>
    );
}
