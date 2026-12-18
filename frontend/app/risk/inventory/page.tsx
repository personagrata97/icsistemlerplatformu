'use client';
import RefreshButton from '@/components/ui/RefreshButton';

import React, { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import Pagination from '@/components/ui/Pagination';
import DataTable, { Column } from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import { DateDisplay } from '@/components/ui/DateDisplay';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { MODULE_TERMS } from '@/lib/terminology';
import { useToast } from '@/components/Toast';
import { riskApi } from '@/lib/risk-api';
import {
    Layers, Shield, RefreshCw, BarChart2
} from 'lucide-react';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function RiskInventoryPage() {
    return (
        <RequireRole allowedRoles={['RISK_UZMANI', 'RISK_YONETICISI', 'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN', 'BIRIM_KULLANICISI', 'AUDIT_UNIT']}>
            <RiskInventoryContent />
        </RequireRole>
    );
}

function RiskInventoryContent() {
    const { showToast } = useToast();

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string[]>([]);
    const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [kpiList, setKpiList] = useState<any[]>([]);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);

    const loadKpis = async () => {
        setLoading(true);
        try {
            const data = await riskApi.getKpis();
            setKpiList(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Risk envanteri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Risk envanteri verileri yüklenirken hata oluştu.'), 'error');
            setKpiList([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadKpis();
    }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, selectedCategory, selectedStatus]);

    const clearFilters = () => {
        setSearchTerm('');
        setSelectedCategory([]);
        setSelectedStatus([]);
    };

    const filtered = kpiList.filter((k: any) => {
        const name = k.kpi_adi || k.name || '';
        const code = k.kpi_kodu || k.code || '';
        const category = k.kategori || k.category || '';
        const durum = k.durum || 'Aktif';
        const q = searchTerm.toLocaleLowerCase('tr-TR');

        const matchesSearch = name.toLocaleLowerCase('tr-TR').includes(q) || code.toLocaleLowerCase('tr-TR').includes(q);
        const matchesCategory = selectedCategory.length === 0 || selectedCategory.includes(category);
        const matchesStatus = selectedStatus.length === 0 || selectedStatus.includes(durum);

        return matchesSearch && matchesCategory && matchesStatus;
    });

    const isFiltered = searchTerm !== '' || selectedCategory.length > 0 || selectedStatus.length > 0;
    const paginatedItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const columns: Column<any>[] = [
        {
            key: 'kpi_kodu',
            header: 'Gösterge Kodu & Tanımı',
            sortable: true,
            render: (row: any) => (
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <CodeBadge code={row.kpi_kodu || row.code} />
                        <span className="font-semibold text-sm text-slate-800">{row.kpi_adi || row.name}</span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1">{row.aciklama || row.description || 'Risk gösterge açıklaması'}</p>
                </div>
            )
        },
        {
            key: 'kategori',
            header: 'Kategori',
            sortable: true,
            render: (row: any) => (
                <span className="text-xs font-medium text-slate-700">{row.kategori || row.category || 'Likidite & Finansal'}</span>
            )
        },
        {
            key: 'birim',
            header: 'Sorumlu Birim',
            sortable: true,
            render: (row: any) => (
                <span className="text-xs text-slate-700">{row.sorumlu_birim || row.unit || 'Risk Yönetimi'}</span>
            )
        },
        {
            key: 'esik_deger',
            header: 'Eşik Değer',
            sortable: true,
            render: (row: any) => (
                <span className="tabular-nums text-xs font-bold text-slate-800">{row.esik_deger || row.threshold || '-'}</span>
            )
        },
        {
            key: 'durum',
            header: 'İzleme Durumu',
            sortable: true,
            render: (row: any) => <StatusBadge type="status" value={row.durum || 'Aktif'} />
        }
    ];

    return (
        <div className="space-y-6 pb-12">
            <PageHeader
                title="Risk Göstergeleri & Limit Envanteri"
                subtitle={`İzlenen risk göstergeleri (KPI), limit eşikleri, izleme dönemleri ve sorumlu birim haritası (${MODULE_TERMS.risk.evren}).`}
                actions={
                    <RefreshButton onClick={loadKpis} />
                }
            />

            {/* Scorecard Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    title="Toplam Risk Göstergesi"
                    value={kpiList.length}
                    icon={Layers}
                    color="blue"
                    active={!isFiltered}
                    onClick={clearFilters}
                />
                <StatCard
                    title="İzleme Dönemi"
                    value={MODULE_TERMS.risk.calismaBirimi}
                    icon={BarChart2}
                    tone="planned"
                />
                <StatCard
                    title="Aktif Limit Kontrolleri"
                    value={kpiList.filter(k => (k.durum || 'Aktif') === 'Aktif').length}
                    icon={Shield}
                    color="emerald"
                    active={selectedStatus.length === 1 && selectedStatus[0] === 'Aktif'}
                    onClick={() => setSelectedStatus(selectedStatus.length === 1 && selectedStatus[0] === 'Aktif' ? [] : ['Aktif'])}
                />
            </div>

            {/* Toolbar */}
            <PageToolbar
                searchPlaceholder="Gösterge kodu veya tanım arayınız..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadKpis}
                filters={
                    <DataFilterPanel
                        data={kpiList}
                        label="Filtrele"
                        onClear={clearFilters}
                        fields={[
                            {
                                id: 'kategori',
                                label: 'Kategori',
                                accessor: (k: any) => k.kategori || k.category || '',
                                value: selectedCategory,
                                onChange: setSelectedCategory,
                                baseOptions: [
                                    { value: 'Likidite', label: 'Likidite Riskleri' },
                                    { value: 'Piyasa', label: 'Piyasa & Kâr Payı / Getiri Riski' },
                                    { value: 'Kredi', label: 'Alacak & Tahsilat Performansı Riski' },
                                    { value: 'Operasyonel', label: 'Operasyonel Risk' },
                                ],
                            },
                            {
                                id: 'durum',
                                label: 'İzleme Durumu',
                                accessor: (k: any) => k.durum || 'Aktif',
                                value: selectedStatus,
                                onChange: setSelectedStatus,
                                baseOptions: [
                                    { value: 'Aktif', label: 'Aktif' },
                                    { value: 'Pasif', label: 'Pasif' },
                                ],
                            },
                        ]}
                    />
                }
            />

            {/* Content Table */}
            <div className="space-y-4">
                <DataTable
                    data={paginatedItems}
                    columns={columns}
                    loading={loading}
                    paginated={false}
                    rowKey="kpi_kodu"
                    searchTerm={searchTerm}
                    hasActiveFilters={isFiltered}
                    onClearFilters={clearFilters}
                    emptyIcon={Layers}
                    emptyTitle="Risk Göstergesi Bulunamadı"
                    emptyDescription="Sistemde henüz tanımlı risk göstergesi bulunmuyor."
                />
                {filtered.length > 0 && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={filtered.length}
                        itemsPerPage={pageSize}
                        onPageChange={setCurrentPage}
                    />
                )}
            </div>
        </div>
    );
}
