'use client';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';


import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import StatusBadge from '@/components/ui/StatusBadge';
import { ShieldAlert, RefreshCw, Calendar, User, Building2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/audit-utils';
import { sanctionApi } from '@/lib/sanction-api';
import Pagination from '@/components/ui/Pagination';
import { getUserErrorMessage } from '@/lib/error-utils';

function MasakListPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [lawFilter, setLawFilter] = useState<string[]>([]);
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [records, setRecords] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await sanctionApi.getListEntities('MASAK_6415_7262', searchTerm, { page, pageSize });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setTotal(data?.total || items.length || 0);
            setRecords(items.map((d: any) => ({
                id: d.id,
                adSoyad: d.adSoyad,
                tur: d.tur || 'GERCEK',
                kararNo: d.kararNo || '-',
                RGNo: d.kimlikNo || '-',
                kanun: d.aciklama || 'MASAK 6415 S.K.',
                tarih: d.created_at ? new Date(d.created_at).toISOString().split('T')[0] : formatDate(new Date())
            })));
        } catch (e: any) {
            showToast(e?.message || 'MASAK verileri yüklenemedi', 'error');
            setRecords([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [searchTerm, page]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm]);

    const filteredRecords = records.filter(r => {
        if (lawFilter.length > 0 && !lawFilter.some(l => r.kanun.includes(l))) return false;
        if (typeFilter.length > 0 && !typeFilter.includes(r.tur)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !String(r.adSoyad || '').toLocaleLowerCase('tr-TR').includes(q) && !String(r.kararNo || '').includes(searchTerm)) return false;
        return true;
    });

    const handleClearAll = () => {
        setSearchTerm('');
        setLawFilter([]);
        setTypeFilter([]);
    };

    const handleRefresh = async () => {
        setLoading(true);
        try {
            await sanctionApi.syncList('MASAK_6415_7262');
            await loadData();
            showToast('MASAK ve Resmî Gazete verileri güncellendi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Senkronizasyon başarısız'), 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="MASAK & Ulusal Listeler" subtitle="Mali Suçları Araştırma Kurulu ve Türkiye Cumhuriyeti resmi dondurma kararları" />
            <PageToolbar
                searchPlaceholder="Kişi, kurum veya Cumhurbaşkanı Karar No ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={handleRefresh}
                filters={
                    <DataFilterPanel
                        data={records}
                        onClear={handleClearAll}
                        fields={[
                            {
                                id: 'kanun',
                                label: 'Mevzuat Kanun Maddesi',
                                accessor: 'kanun',
                                value: lawFilter,
                                onChange: setLawFilter,
                                baseOptions: [
                                    { value: '6415', label: '6415 S.K. (Terörün Finansmanı)' },
                                    { value: '7262', label: '7262 S.K. (Kitle İmha Silahları)' },
                                    { value: '5549', label: '5549 S.K. (AML / ŞİB)' },
                                ],
                            },
                            {
                                id: 'tur',
                                label: 'Müşteri Türü',
                                accessor: 'tur',
                                value: typeFilter,
                                onChange: setTypeFilter,
                                baseOptions: [
                                    { value: 'GERCEK', label: 'Gerçek Kişi' },
                                    { value: 'TUZEL', label: 'Tüzel Kişi' },
                                ],
                                labelMap: { GERCEK: 'Gerçek Kişi', TUZEL: 'Tüzel Kişi' },
                            },
                        ]}
                    />
                }
                rightActions={
                    <Button variant="primary" isLoading={loading} leftIcon={<RefreshCw size={16} />} onClick={handleRefresh}>
                        Resmî Gazete API Güncelle
                    </Button>
                }
            />
            <DataTable
                columns={[
                    {
                        key: 'adSoyad',
                        header: 'Kişi / Kurum Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-red-50 text-red-600 rounded-lg shrink-0">
                                    {item.tur === 'TUZEL' ? <Building2 size={18} /> : <User size={18} />}
                                </div>
                                <span className="font-bold text-gray-900">{item.adSoyad}</span>
                            </div>
                        )
                    },
                    {
                        key: 'tur',
                        header: 'Tür',
                        width: '100px',
                        render: (item: any) => (
                            <span className="text-xs font-semibold px-2 py-0.5 bg-gray-100 text-gray-700 rounded">
                                {item.tur === 'TUZEL' ? 'Tüzel' : 'Gerçek'}
                            </span>
                        )
                    },
                    {
                        key: 'kanun',
                        header: 'Mevzuat Maddesi',
                        width: '160px',
                        render: (item: any) => (
                            <StatusBadge value={item.kanun} type="risk" />
                        )
                    },
                    {
                        key: 'kararNo',
                        header: 'Cumhurbaşkanı Karar No',
                        width: '180px',
                        render: (item: any) => (
                            <code className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 border border-gray-200 px-2 py-1 rounded">
                                Karar No: {item.kararNo}
                            </code>
                        )
                    },
                    {
                        key: 'RGNo',
                        header: 'Resmî Gazete Sayısı',
                        width: '160px',
                        render: (item: any) => (
                            <span className="tabular-nums text-xs text-gray-600">S. {item.RGNo}</span>
                        )
                    },
                    {
                        key: 'tarih',
                        header: 'Yayın Tarihi',
                        width: '140px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-600 tabular-nums">
                                <Calendar size={13} className="text-gray-400" />
                                <span>{formatDate(item.tarih)}</span>
                            </div>
                        )
                    }
                ]}
                data={filteredRecords}
                loading={loading}
                paginated={false}
                searchTerm={searchTerm}
                onClearFilters={handleClearAll}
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


export default function MasakListPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <MasakListPageContent />
        </RequireRole>
    );
}
