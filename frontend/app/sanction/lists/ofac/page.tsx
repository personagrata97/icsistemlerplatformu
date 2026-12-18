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
import { Globe, RefreshCw, Calendar, User, Building2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/audit-utils';
import { sanctionApi } from '@/lib/sanction-api';
import Pagination from '@/components/ui/Pagination';
import { getUserErrorMessage } from '@/lib/error-utils';

function OfacListPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [programFilter, setProgramFilter] = useState<string[]>([]);
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [records, setRecords] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await sanctionApi.getListEntities('OFAC_SDN', searchTerm, { page, pageSize });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setTotal(data?.total || items.length || 0);
            setRecords(items.map((d: any) => ({
                id: d.id,
                sdnId: d.externalId || d.id,
                adSoyad: d.adSoyad,
                tur: d.tur || 'GERCEK',
                program: d.aciklama || 'OFAC SDN',
                pasaportNo: d.kimlikNo || '-',
                tarih: d.created_at ? new Date(d.created_at).toISOString().split('T')[0] : formatDate(new Date())
            })));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'OFAC verileri yüklenemedi'), 'error');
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
        if (programFilter.length > 0 && !programFilter.some(p => r.program.includes(p))) return false;
        if (typeFilter.length > 0 && !typeFilter.includes(r.tur)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !String(r.adSoyad || '').toLocaleLowerCase('tr-TR').includes(q) && !String(r.sdnId || '').includes(searchTerm) && !String(r.program || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        return true;
    });

    const handleRefresh = async () => {
        setLoading(true);
        try {
            await sanctionApi.syncList('OFAC_SDN');
            await loadData();
            showToast('OFAC SDN Listesi güncellendi.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Senkronizasyon başarısız'), 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="OFAC Listesi" subtitle="ABD Hazine Bakanlığı Yabancı Varlıkları Kontrol Ofisi yaptırım veri tabanı" />
            <PageToolbar
                searchPlaceholder="SDN ID, İsim veya Program Kodu ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={handleRefresh}
                filters={
                    <DataFilterPanel
                        data={records}
                        onClear={() => { setProgramFilter([]); setTypeFilter([]); }}
                        fields={[
                            {
                                id: 'program',
                                label: 'Yaptırım Programı',
                                accessor: 'program',
                                value: programFilter,
                                onChange: setProgramFilter,
                                baseOptions: [
                                    { value: 'SDGT', label: 'SDGT (Küresel Terörizm)' },
                                    { value: 'RUSSIA', label: 'RUSSIA-EO (Rusya Yaptırımları)' },
                                    { value: 'VENEZUELA', label: 'VENEZUELA (Venezuela Yaptırımları)' },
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
                        OFAC XML Senkronize Et
                    </Button>
                }
            />
            <DataTable
                columns={[
                    {
                        key: 'sdnId',
                        header: 'SDN ID',
                        width: '110px',
                        render: (item: any) => (
                            <code className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded">
                                #{item.sdnId}
                            </code>
                        )
                    },
                    {
                        key: 'adSoyad',
                        header: 'Kişi / Kurum Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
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
                        key: 'program',
                        header: 'Yaptırım Programı',
                        width: '180px',
                        render: (item: any) => (
                            <StatusBadge value={item.program} type="risk" />
                        )
                    },
                    {
                        key: 'pasaportNo',
                        header: 'Pasaport / Kimlik No',
                        width: '150px',
                        render: (item: any) => (
                            <span className="tabular-nums text-xs text-gray-600">{item.pasaportNo}</span>
                        )
                    },
                    {
                        key: 'tarih',
                        header: 'Listeye Giriş Tarihi',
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
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() || programFilter.length > 0 || typeFilter.length > 0)}
                onClearFilters={() => { setProgramFilter([]); setTypeFilter([]); setSearchTerm(''); }}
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


export default function OfacListPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <OfacListPageContent />
        </RequireRole>
    );
}
