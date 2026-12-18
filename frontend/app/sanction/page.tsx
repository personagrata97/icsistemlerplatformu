'use client';
import RequireRole from '@/components/auth/RequireRole';

import { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import DataTable from '@/components/ui/DataTable';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { Shield, Search, AlertTriangle, Database } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { sanctionApi } from '@/lib/sanction-api';
import Link from 'next/link';
import Pagination from '@/components/ui/Pagination';

function getMatchStatusBadge(durum: string): { value: string; type: 'risk' | 'status' } {
    if (durum === 'ACIK') return { value: 'Kritik', type: 'risk' };
    if (durum === 'DOGRULANDI') return { value: 'Kritik', type: 'risk' };
    if (durum === 'INCELEMEDE') return { value: 'İnceleniyor', type: 'status' };
    if (durum === 'YANLIS_ESLESME') return { value: 'Yanlış Eşleşme', type: 'status' };
    return { value: durum || '-', type: 'status' };
}

function SanctionDashboardPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [listFilter, setListFilter] = useState('ALL');
    const [stats, setStats] = useState<any>({ totalCustomers: 0, criticalMatches: 0, inReviewMatches: 0, activeLists: 0 });
    const [matches, setMatches] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const [statsRes, matchesRes] = await Promise.all([
                sanctionApi.getDashboardStats(),
                sanctionApi.getMatches({ search: searchTerm, status: statusFilter, list: listFilter, page, pageSize })
            ]);
            if (statsRes) setStats(statsRes);
            const items = matchesRes?.items || (Array.isArray(matchesRes) ? matchesRes : []);
            setTotal(matchesRes?.total ?? items.length ?? 0);
            setMatches(items);
        } catch (e: any) {
            showToast(e?.message || 'Veriler yüklenirken hata oluştu', 'error');
            setMatches([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [searchTerm, statusFilter, listFilter, page]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm, statusFilter, listFilter]);

    return (
        <div className="space-y-6">
            <PageHeader
                title="Yaptırım Taraması ve MASAK Uyum Paneli"
                subtitle="MASAK (5549/6415/7262), Resmî Gazete, OFAC ve BM Listeleri Canlı Uyum Takibi"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Taranan Portföy"
                    value={(stats.totalCustomers ?? 0).toLocaleString('tr-TR')}
                    color="blue"
                    icon={<Shield size={20} />}
                    active={statusFilter === 'ALL' && listFilter === 'ALL'}
                    onClick={() => { setStatusFilter('ALL'); setListFilter('ALL'); }}
                />
                <StatCard
                    title="Kritik Eşleşme Uyarısı"
                    value={stats.criticalMatches ?? 0}
                    color="red"
                    icon={<AlertTriangle size={20} />}
                    active={statusFilter === 'ACIK'}
                    onClick={() => setStatusFilter(statusFilter === 'ACIK' ? 'ALL' : 'ACIK')}
                />
                <StatCard
                    title="İncelemedeki Kayıtlar"
                    value={stats.inReviewMatches ?? 0}
                    color="yellow"
                    icon={<Search size={20} />}
                    active={statusFilter === 'INCELEMEDE'}
                    onClick={() => setStatusFilter(statusFilter === 'INCELEMEDE' ? 'ALL' : 'INCELEMEDE')}
                />
                <StatCard
                    title="Aktif Yaptırım Listeleri"
                    value={stats.activeLists ?? 0}
                    color="green"
                    icon={<Database size={20} />}
                    href="/sanction/lists"
                />
            </div>

            <PageToolbar
                searchPlaceholder="Müşteri adı veya TCKN ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={matches}
                        onClear={() => { setStatusFilter('ALL'); setListFilter('ALL'); }}
                        fields={[
                            {
                                id: 'durum',
                                label: 'Durum',
                                accessor: 'durum',
                                value: statusFilter !== 'ALL' ? [statusFilter] : [],
                                onChange: (vals) => setStatusFilter(vals[vals.length - 1] || 'ALL'),
                                isMulti: false,
                                baseOptions: [
                                    { value: 'ACIK', label: 'Açık / Kritik Uyarılar' },
                                    { value: 'INCELEMEDE', label: 'İncelemedekiler' },
                                    { value: 'DOGRULANDI', label: 'Doğrulandı (Dondurulan)' },
                                    { value: 'YANLIS_ESLESME', label: 'Yanlış Eşleşme (Kapatılan)' },
                                ],
                                labelMap: {
                                    ACIK: 'Açık / Kritik Uyarılar',
                                    INCELEMEDE: 'İncelemedekiler',
                                    DOGRULANDI: 'Doğrulandı (Dondurulan)',
                                    YANLIS_ESLESME: 'Yanlış Eşleşme (Kapatılan)',
                                },
                            },
                            {
                                id: 'liste',
                                label: 'Yaptırım Listesi',
                                accessor: 'liste',
                                value: listFilter !== 'ALL' ? [listFilter] : [],
                                onChange: (vals) => setListFilter(vals[vals.length - 1] || 'ALL'),
                                isMulti: false,
                                baseOptions: [
                                    { value: 'MASAK', label: 'MASAK (5549/6415/7262)' },
                                    { value: 'OFAC', label: 'OFAC SDN' },
                                    { value: 'UN', label: 'BM Güvenlik Konseyi' },
                                    { value: 'EU', label: 'Avrupa Birliği (EU)' },
                                    { value: 'INTERNAL', label: 'Kurum İçi Kara Liste' },
                                ],
                            },
                        ]}
                    />
                }
                rightActions={
                    <div className="flex gap-2">
                        <Link href="/sanction/scan">
                            <Button variant="primary" leftIcon={<Search size={16} />}>Anlık Sorgula</Button>
                        </Link>
                    </div>
                }
            />

            <DataTable
                loading={loading}
                paginated={false}
                columns={[
                    { key: 'musteriAd', header: 'Müşteri Ad Soyad', sortable: true },
                    { key: 'tckn', header: 'TCKN / Kimlik', width: '110px' },
                    { key: 'liste', header: 'Yaptırım Listesi' },
                    {
                        key: 'skor',
                        header: 'Skor',
                        width: '96px',
                        align: 'center',
                        render: (item: any) => (
                            <StatusBadge value={item.skor >= 95 ? 'KRİTİK' : 'ORTA'} type="risk" />
                        )
                    },
                    {
                        key: 'durum',
                        header: 'Durum',
                        width: '140px',
                        render: (item: any) => {
                            const badge = getMatchStatusBadge(item.durum);
                            return <StatusBadge value={item.durum === 'DOGRULANDI' ? 'Doğrulandı' : badge.value} type={badge.type} />;
                        }
                    },
                    { key: 'tarih', header: 'Tarih', type: 'date', width: '105px' },
                    {
                        key: 'action',
                        header: 'İşlem',
                        width: '100px',
                        align: 'center',
                        render: () => (
                            <Link href="/sanction/results">
                                <Button size="sm" variant="secondary" className="whitespace-nowrap">İncele</Button>
                            </Link>
                        )
                    }
                ]}
                data={matches}
                searchTerm={searchTerm}
                onClearFilters={() => { setSearchTerm(''); setStatusFilter('ALL'); setListFilter('ALL'); }}
                rowKey="id"
            />
            <Pagination
                currentPage={page}
                totalItems={total}
                itemsPerPage={pageSize}
                onPageChange={setPage}
            />
        </div>
    );
}

export default function SanctionDashboardPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionDashboardPageContent />
        </RequireRole>
    );
}
