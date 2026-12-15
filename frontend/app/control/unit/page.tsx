'use client';
import RefreshButton from '@/components/ui/RefreshButton';

import React, { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { Column } from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import TableActions from '@/components/ui/TableActions';
import PersonCell from '@/components/ui/PersonCell';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { MODULE_TERMS } from '@/lib/terminology';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { controlApi } from '@/lib/control-api';
import { useRouter } from 'next/navigation';
import {
    LayoutDashboard, Clock, AlertTriangle, ShieldCheck, CheckCircle2,
    ArrowRight, FileText, RefreshCw
} from 'lucide-react';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function ControlUnitDashboardPage() {
    return (
        <RequireRole allowedRoles={['BIRIM_KULLANICISI', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlUnitDashboardContent />
        </RequireRole>
    );
}

function ControlUnitDashboardContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const { user } = useAuth();

    const [loading, setLoading] = useState(true);
    const [deficiencies, setDeficiencies] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [severityFilter, setSeverityFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);

    const filteredDeficiencies = deficiencies.filter((d) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            (d.code && String(d.code).toLocaleLowerCase('tr-TR').includes(q)) ||
            (d.title && String(d.title).toLocaleLowerCase('tr-TR').includes(q)) ||
            (d.description && String(d.description).toLocaleLowerCase('tr-TR').includes(q));
        const matchesSeverity = severityFilter.length === 0 || severityFilter.includes(d.severity);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(d.status);
        return matchesSearch && matchesSeverity && matchesStatus;
    });

    const loadData = async () => {
        setLoading(true);
        try {
            const department = user?.department || undefined;
            const data = await controlApi.getDeficiencies({ department, page: 1, pageSize: 500 });
            const list = Array.isArray(data) ? data : (data?.items || []);
            setDeficiencies(list);
        } catch (error) {
            console.error('Birim kontrol verileri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Birim kontrol verileri yüklenirken hata oluştu.'), 'error');
            setDeficiencies([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [user?.department]);

    // Scorecard calculations
    const pendingResponsesCount = deficiencies.filter(d => d.unitResponse === 'BEKLEMEDE' && d.status === 'Mutabakata Gönderildi').length;
    const activeActionsCount = deficiencies.filter(d => ['Açık', 'Uzlaşıldı', 'Uyuşmazlık', 'Aksiyonda', 'Tebliğ Edildi'].includes(d.status)).length;
    const overdueCount = deficiencies.filter(d => {
        if (d.status === 'Kapalı') return false;
        if (!d.dueDate) return false;
        return new Date(d.dueDate) < new Date();
    }).length;
    const closedCount = deficiencies.filter(d => d.status === 'Kapalı').length;

    const columns: Column<any>[] = [
        {
            key: 'code',
            header: `${MODULE_TERMS.control.tespitAdi} Kodu & Tanım`,
            render: (row: any) => (
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <CodeBadge code={row.code || row.id} />
                        <span
                            className="font-semibold text-sm text-slate-800 hover:text-teal-700 cursor-pointer"
                            onClick={() => router.push('/control/unit/deficiencies')}
                        >
                            {row.title}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1">{row.description}</p>
                </div>
            )
        },
        {
            key: 'severity',
            header: 'Önem Düzeyi',
            sortable: true,
            render: (row: any) => <StatusBadge type="risk" value={row.severity} />
        },
        {
            key: 'status',
            header: 'İş Akış Durumu',
            sortable: true,
            render: (row: any) => <StatusBadge type="status" value={row.status} />
        },
        {
            key: 'unitResponse',
            header: 'Birim Yanıtı',
            sortable: true,
            render: (row: any) => <StatusBadge type="status" value={row.unitResponse || 'BEKLEMEDE'} />
        },
        {
            key: 'actions',
            header: 'İşlem',
            sortable: true,
            render: (row: any) => (
                <TableActions
                    items={[
                        {
                            label: 'Detaya Git',
                            icon: <FileText size={14} />,
                            onClick: () => router.push('/control/unit/deficiencies')
                        }
                    ]}
                />
            )
        }
    ];

    return (
        <div className="space-y-6 pb-12">
            <PageHeader
                title="Sorumlu Birim Kontrol Portalı"
                subtitle={`Biriminizin (${user?.department || 'Tüm Birimler'}) sorumluluğundaki kontrol eksiklikleri, mutabakat yanıtları ve aksiyon takip göstergeleri.`}
                actions={
                    <Button variant="primary" size="sm" onClick={() => router.push('/control/unit/deficiencies')} leftIcon={<ArrowRight size={14} />}>
                        Eksiklik & Aksiyon Listesi
                    </Button>
                }
            />

            {/* Scorecard Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Yanıt Bekleyen Mutabakatlar"
                    value={pendingResponsesCount}
                    icon={Clock}
                    color="amber"
                    onClick={() => router.push('/control/unit/deficiencies')}
                />
                <StatCard
                    title="Süren Aksiyonlar"
                    value={activeActionsCount}
                    icon={ShieldCheck}
                    color="blue"
                    onClick={() => router.push('/control/unit/deficiencies')}
                />
                <StatCard
                    title="Geciken Aksiyonlar"
                    value={overdueCount}
                    icon={AlertTriangle}
                    color="red"
                    onClick={() => router.push('/control/unit/deficiencies')}
                />
                <StatCard
                    title="Kapanan Eksiklikler"
                    value={closedCount}
                    icon={CheckCircle2}
                    color="emerald"
                    onClick={() => router.push('/control/unit/deficiencies')}
                />
            </div>

            {/* Recent Deficiencies List */}
            <div className="space-y-4">
                <SectionHeader
                    variant="plain"
                    icon={ShieldCheck}
                    title={`Son Tebliğ Edilen Kontrol Eksiklikleri (${filteredDeficiencies.length})`}
                />

                <PageToolbar
                    searchPlaceholder="Eksiklik kodu veya başlığı ara..."
                    searchValue={searchTerm}
                    onSearchChange={setSearchTerm}
                    onRefresh={loadData}
                    filters={
                        <DataFilterPanel
                            data={deficiencies}
                            onClear={() => { setSeverityFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                            fields={[
                                { id: 'severity', label: 'Önem Düzeyi', accessor: 'severity', value: severityFilter, onChange: setSeverityFilter },
                                { id: 'status', label: 'İş Akış Durumu', accessor: 'status', value: statusFilter, onChange: setStatusFilter },
                            ]}
                        />
                    }
                />

                {deficiencies.length === 0 && !loading ? (
                    <EmptyState
                        icon={LayoutDashboard}
                        title="Eksiklik Kaydı Bulunamadı"
                        description="Biriminizin sorumluluğunda tanımlı veya tebliğ edilmiş kontrol eksikliği kaydı bulunmuyor."
                    />
                ) : (
                    <DataTable
                        data={filteredDeficiencies.slice(0, 10)}
                        columns={columns}
                        loading={loading}
                        searchTerm={searchTerm}
                        hasActiveFilters={severityFilter.length > 0 || statusFilter.length > 0}
                        onClearFilters={() => { setSeverityFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                        rowKey="id"
                        onRowClick={() => router.push('/control/unit/deficiencies')}
                    />
                )}
            </div>
        </div>
    );
}
