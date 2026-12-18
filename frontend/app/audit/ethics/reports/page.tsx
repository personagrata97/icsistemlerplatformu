'use client';
import { useState, useEffect } from 'react';

export const dynamic = 'force-dynamic';
import {
    Shield, PieChart, BarChart, TrendingUp, AlertTriangle, CheckCircle,
    Calendar, Download, ArrowLeft, Users, RefreshCw, Eye
} from 'lucide-react';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import LoadingState from '@/components/ui/LoadingState';
import Link from 'next/link';
import { useAuditTitle } from '@/context/AuditTitleContext';
import StatCard from '@/components/ui/StatCard';
import Button from '@/components/ui/Button';
import ActionLink from '@/components/ui/ActionLink';
import TableActions from '@/components/ui/TableActions';
import { useRouter } from 'next/navigation';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable, { Column } from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import InfoRow from '@/components/ui/InfoRow';
import RequireRole from '@/components/auth/RequireRole';
import { getUserErrorMessage } from '@/lib/error-utils';

function EthicsReportsPageContent() {
    const { setTitle, setSubtitle } = useAuditTitle();
    const router = useRouter();
    const { showToast } = useToast();
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [priorityFilter, setPriorityFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [sortColumn, setSortColumn] = useState('');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

    useEffect(() => {
        setTitle('Etik Raporları');
        setSubtitle('Etik bildirim istatistikleri ve vaka analizleri');
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getEthicsStats();
            setStats(data);
        } catch (error) {
            console.error('Etik rapor istatistikleri yükleme hatası:', error);
            setStats({
                totalReports: 0,
                openReports: 0,
                investigating: 0,
                closedReports: 0,
                categoryStats: [],
                priorityStats: { critical: 0, high: 0, medium: 0, low: 0 },
                recentReports: []
            });
            showToast(getUserErrorMessage(error, 'Rapor verileri yüklenirken hata oluştu'), 'error');
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <LoadingState message="İstatistikler yükleniyor..." />;

    const recentReports = stats?.recentReports || [];
    const filteredReports = recentReports.filter((r: any) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            (r.type || r.title || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (r.id || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (r.trackingCode || '').toLocaleLowerCase('tr-TR').includes(q);
        const matchesPriority = priorityFilter.length === 0 || (r.priority && priorityFilter.includes(r.priority));
        const matchesStatus = statusFilter.length === 0 || (r.status && statusFilter.includes(r.status));
        return matchesSearch && matchesPriority && matchesStatus;
    });

    return (
        <div className="space-y-6">
            <PageHeader
                title="Etik Bildirim İstatistikleri"
                subtitle="Sistemdeki toplam bildirimler, öncelik dağılımları ve kategori bazlı vaka analizleri."
            />

            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Bildirim"
                    value={stats?.totalReports || 0}
                    icon={Shield}
                    color="blue"
                    infoTooltip="Sisteme kaydedilen toplam etik ihbar ve bildirim sayısı"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Açık Vakalar"
                    value={stats?.openReports || 0}
                    icon={AlertTriangle}
                    color="amber"
                    infoTooltip="Henüz karara bağlanmamış incelemedeki vakalar"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Yeni'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Yeni' ? [] : ['Yeni'])}
                />
                <StatCard
                    title="İncelenen Vakalar"
                    value={stats?.investigating || 0}
                    icon={Users}
                    color="purple"
                    infoTooltip="Müfettiş/Etik Kurul ataması yapılmış detaylı incelemedekiler"
                    active={statusFilter.length === 1 && statusFilter[0] === 'İnceleniyor'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'İnceleniyor' ? [] : ['İnceleniyor'])}
                />
                <StatCard
                    title="Kapatılan Vakalar"
                    value={stats?.closedReports || 0}
                    icon={CheckCircle}
                    color="emerald"
                    infoTooltip="Karara bağlanarak arşive kaldırılan bildirimler"
                    active={statusFilter.length === 2 && statusFilter.includes('Sonuçlandı') && statusFilter.includes('Kapatıldı')}
                    onClick={() => setStatusFilter(
                        statusFilter.length === 2 && statusFilter.includes('Sonuçlandı') && statusFilter.includes('Kapatıldı')
                            ? []
                            : ['Sonuçlandı', 'Kapatıldı']
                    )}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Rapor ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                filters={
                    <DataFilterPanel
                        data={recentReports}
                        onClear={() => { setPriorityFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'priority', label: 'Öncelik', accessor: 'priority', value: priorityFilter, onChange: setPriorityFilter },
                            { id: 'status', label: 'Durum', accessor: 'status', value: statusFilter, onChange: setStatusFilter },
                        ]}
                    />
                }
            />

            <DataTable
                data={filteredReports}
                searchTerm={searchTerm}
                hasActiveFilters={priorityFilter.length > 0 || statusFilter.length > 0}
                onClearFilters={() => { setPriorityFilter([]); setStatusFilter([]); setSearchTerm(''); }}
                columns={[
                    {
                        key: 'id',
                        header: 'Kod',
                        align: 'left',
                        render: (item: any) => <CodeBadge code={item.trackingCode || item.id}/>
                    },
                    {
                        key: 'type',
                        header: 'Kategori / Konu',
                        align: 'left',
                        sortable: true,
                        render: (item: any) => item.type || item.title || '-'
                    },
                    {
                        key: 'priority',
                        header: 'Öncelik',
                        align: 'left',
                        sortable: true,
                        type: 'risk'
                    },
                    {
                        key: 'status',
                        header: 'Durum',
                        align: 'left',
                        sortable: true,
                        type: 'status'
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        align: 'center',
                        render: (item: any) => (
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                <TableActions items={[{ label: 'Detayı İncele', icon: Eye, onClick: () => router.push(`/audit/ethics?id=${item.id}`) }]} />
                            </div>
                        )
                    }
                ]}
                className="border-none"
                rowKey="id"
                paginated
                itemsPerPage={10}
            />
        </div>
    );
}

export default function EthicsReportsPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'AUDIT_ADMIN', 'ETHICS_OFFICER', 'BOARD_CHAIRMAN', 'SUPER_ADMIN', 'AUDIT_MANAGER']}>
            <EthicsReportsPageContent />
        </RequireRole>
    );
}
