'use client';
import RequireRole from '@/components/auth/RequireRole';


import React, { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatCard from '@/components/ui/StatCard';
import { auditApi, Control } from '@/lib/audit-api';
import { Shield, Target, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

function ControlsPageContent() {
    const [controls, setControls] = useState<Control[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [frequencyFilter, setFrequencyFilter] = useState<string[]>([]);
    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const { showToast } = useToast();

    useEffect(() => {
        loadData();
    }, [page]);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getAllControls({ page, pageSize: 20 });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setControls(items);
            setTotalItems(data?.total ?? items.length);
        } catch (error) {
            console.error('Kontroller yüklenirken hata oluştu:', error);
            showToast(getUserErrorMessage(error, 'Kontroller yüklenirken bir hata oluştu.'), 'error');
            setControls([]);
            setTotalItems(0);
        } finally {
            setLoading(false);
        }
    };

    const filteredControls = controls.filter(c => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            (c.name?.toLocaleLowerCase('tr-TR').includes(q)) ||
            (c.code?.toLocaleLowerCase('tr-TR').includes(q)) ||
            (c.description?.toLocaleLowerCase('tr-TR').includes(q));
        const matchesType = typeFilter.length === 0 || (c.type && typeFilter.includes(c.type));
        const matchesFreq = frequencyFilter.length === 0 || (c.frequency && frequencyFilter.includes(c.frequency));
        return matchesSearch && matchesType && matchesFreq;
    });

    const stats = {
        total: totalItems || controls.length,
        preventive: controls.filter(c => c.type === 'Önleyici').length,
        detective: controls.filter(c => c.type === 'Tespit Edici').length,
        corrective: controls.filter(c => c.type === 'Düzeltici').length,
    };

    return (
        <div className="space-y-6">
            <PageHeader 
                title="Kontrol Kütüphanesi" 
                subtitle="Sistem genelindeki tüm risk kontrollerinin merkezi envanteri ve etkinlik durumları" 
            />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kontrol"
                    value={stats.total}
                    icon={<Shield size={20} />}
                    color="blue"
                    active={typeFilter.length === 0}
                    onClick={() => setTypeFilter([])}
                />
                <StatCard
                    title="Önleyici Kontroller"
                    value={stats.preventive}
                    icon={<ShieldCheck size={20} />}
                    color="emerald"
                    active={typeFilter.length === 1 && typeFilter[0] === 'Önleyici'}
                    onClick={() => setTypeFilter(typeFilter.length === 1 && typeFilter[0] === 'Önleyici' ? [] : ['Önleyici'])}
                />
                <StatCard
                    title="Tespit Edici Kontroller"
                    value={stats.detective}
                    icon={<Target size={20} />}
                    color="amber"
                    active={typeFilter.length === 1 && typeFilter[0] === 'Tespit Edici'}
                    onClick={() => setTypeFilter(typeFilter.length === 1 && typeFilter[0] === 'Tespit Edici' ? [] : ['Tespit Edici'])}
                />
                <StatCard
                    title="Düzeltici Kontroller"
                    value={stats.corrective}
                    icon={<AlertTriangle size={20} />}
                    color="rose"
                    active={typeFilter.length === 1 && typeFilter[0] === 'Düzeltici'}
                    onClick={() => setTypeFilter(typeFilter.length === 1 && typeFilter[0] === 'Düzeltici' ? [] : ['Düzeltici'])}
                />
            </div>

            <PageToolbar
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                searchPlaceholder="Kontrol adı, kodu veya açıklamasında ara..."
                onRefresh={loadData}
                showAddButton={false}
                filters={
                    <DataFilterPanel
                        data={controls}
                        onClear={() => { setTypeFilter([]); setFrequencyFilter([]); setSearchTerm(''); }}
                        fields={[
                            {
                                id: 'type',
                                label: 'Tür',
                                accessor: 'type',
                                value: typeFilter,
                                onChange: setTypeFilter,
                                baseOptions: [
                                    { value: 'Önleyici', label: 'Önleyici' },
                                    { value: 'Tespit Edici', label: 'Tespit Edici' },
                                    { value: 'Düzeltici', label: 'Düzeltici' },
                                ],
                            },
                            {
                                id: 'frequency',
                                label: 'Frekans',
                                accessor: 'frequency',
                                value: frequencyFilter,
                                onChange: setFrequencyFilter,
                            },
                        ]}
                    />
                }
            />

            <DataTable
                data={filteredControls}
                loading={loading}
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={typeFilter.length > 0 || frequencyFilter.length > 0}
                onClearFilters={() => { setTypeFilter([]); setFrequencyFilter([]); setSearchTerm(''); }}
                paginated={true}
                manualPagination={true}
                currentPage={page}
                totalItems={totalItems}
                onPageChange={setPage}
                itemsPerPage={20}
                columns={[
                    { key: 'code', header: 'Kontrol Kodu',
            sortable: true, render: (row: any) => <span className="tabular-nums text-xs font-semibold text-gray-700 bg-gray-100 px-2 py-1 rounded">{row.code || '-'}</span> },
                    { key: 'name', header: 'Kontrol Adı',
            sortable: true, render: (row: any) => <span className="font-medium text-gray-800">{row.name}</span> },
                    { key: 'type', header: 'Tür',
            sortable: true, render: (row: any) => row.type || '-' },
                    { key: 'frequency', header: 'Frekans',
            sortable: true, render: (row: any) => row.frequency || '-' },
                    { key: 'description', header: 'Açıklama',
            sortable: true, render: (row: any) => <span className="text-gray-500 text-sm">{row.description || '-'}</span> }
                ]}
            />
        </div>
    );
}


export default function ControlsPage() {
    return (
        <RequireRole allowedRoles={['MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlsPageContent />
        </RequireRole>
    );
}
