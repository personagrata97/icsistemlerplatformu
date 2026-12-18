'use client';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';


import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { RefreshCw, Database, Clock, Globe } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import Link from 'next/link';
import { sanctionApi } from '@/lib/sanction-api';

const LIST_CODE_TO_ROUTE: Record<string, string> = {
    MASAK_6415_7262: 'masak',
    MASAK_5549_6415_7262: 'masak',
    OFAC_SDN: 'ofac',
    UN_SECURITY_COUNCIL: 'un',
    EU_CONSOLIDATED: 'eu',
    INTERNAL_BLACK_LIST: 'custom',
};

function SanctionListsOverviewPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [syncingKod, setSyncingKod] = useState<string | null>(null);
    const [lists, setLists] = useState<any[]>([]);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await sanctionApi.getLists();
            setLists(Array.isArray(data) ? data : []);
        } catch (e: any) {
            showToast(e?.message || 'Yaptırım listeleri yüklenemedi', 'error');
            setLists([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleSync = async (kod: string) => {
        setSyncingKod(kod);
        try {
            const res = await sanctionApi.syncList(kod);
            showToast(`${kod} senkronize edildi (${res?.toplamKayit ?? 0} kayıt).`, 'success');
            await loadData();
        } catch (e: any) {
            showToast(e?.message || `${kod} senkronizasyonu başarısız oldu.`, 'error');
        } finally {
            setSyncingKod(null);
        }
    };

    const filteredLists = lists.filter(l => {
        if (statusFilter.length > 0 && !statusFilter.includes(l.durum)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !String(l.ad || '').toLocaleLowerCase('tr-TR').includes(q) && !String(l.kod || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Yaptırım Listeleri" subtitle="Küresel ve ulusal yaptırım listelerinin versiyon, veri tazeliği ve kaynak yönetimi" />
            <PageToolbar
                searchPlaceholder="Liste adı veya kodu ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={lists}
                        onClear={() => setStatusFilter([])}
                        fields={[
                            {
                                id: 'durum',
                                label: 'Entegrasyon Durumu',
                                accessor: 'durum',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'AKTIF', label: 'Aktif Entegrasyon' },
                                    { value: 'PASIF', label: 'Pasif Entegrasyon' },
                                ],
                                labelMap: {
                                    AKTIF: 'Aktif Entegrasyon',
                                    PASIF: 'Pasif Entegrasyon',
                                },
                            },
                        ]}
                    />
                }
            />

            <DataTable
                columns={[
                    {
                        key: 'kod',
                        header: 'Liste Kodu',
                        width: '210px',
                        render: (item: any) => (
                            <code className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-md">
                                {item.kod}
                            </code>
                        )
                    },
                    {
                        key: 'ad',
                        header: 'Yaptırım Listesi Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
                                    <Database size={18}/>
                                </div>
                                <span className="font-bold text-gray-900">{item.ad}</span>
                            </div>
                        )
                    },
                    {
                        key: 'kaynak',
                        header: 'Veri Kaynağı',
                        width: '200px',
                        render: (item: any) => (
                            <span className="text-xs text-gray-700 font-medium">{item.kaynak}</span>
                        )
                    },
                    {
                        key: 'kayitSayisi',
                        header: 'Kayıt Sayısı',
                        width: '130px',
                        align: 'right',
                        render: (item: any) => (
                            <span className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 px-2 py-0.5 rounded">
                                {item.kayitSayisi?.toLocaleString('tr-TR')}
                            </span>
                        )
                    },
                    {
                        key: 'sonGuncelleme',
                        header: 'Son Güncelleme',
                        width: '160px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-500 tabular-nums">
                                <Clock size={13} className="text-gray-400" />
                                <span>{item.sonGuncelleme}</span>
                            </div>
                        )
                    },
                    {
                        key: 'action',
                        header: 'İşlemler',
                        width: '180px',
                        align: 'center',
                        render: (item: any) => {
                            const routeSlug = LIST_CODE_TO_ROUTE[item.kod] || 'masak';
                            return (
                                <div className="flex gap-2 justify-center">
                                    <Link href={`/sanction/lists/${routeSlug}`}>
                                        <Button size="sm" variant="secondary">Detay</Button>
                                    </Link>
                                    <Button
                                        size="sm"
                                        variant="primary"
                                        isLoading={syncingKod === item.kod}
                                        leftIcon={<RefreshCw size={14} />}
                                        onClick={() => handleSync(item.kod)}
                                    >
                                        Senkronize Et
                                    </Button>
                                </div>
                            );
                        }
                    }
                ]}
                data={filteredLists}
                loading={loading}
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() || statusFilter.length > 0)}
                onClearFilters={() => { setStatusFilter([]); setSearchTerm(''); }}
                paginated
                itemsPerPage={10}
            />
        </div>
    );
}


export default function SanctionListsOverviewPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionListsOverviewPageContent />
        </RequireRole>
    );
}
