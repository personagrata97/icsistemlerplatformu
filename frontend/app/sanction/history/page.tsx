'use client';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';


import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { Clock, Activity, ShieldCheck, ShieldAlert, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { sanctionApi } from '@/lib/sanction-api';
import Pagination from '@/components/ui/Pagination';

function SanctionHistoryPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [triggerFilter, setTriggerFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [history, setHistory] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const trigger = triggerFilter.length === 1 ? triggerFilter[0] : undefined;
            const data = await sanctionApi.getHistory({ page, pageSize, search: searchTerm || undefined, trigger });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setHistory(items);
            setTotal(data?.total ?? items.length ?? 0);
        } catch (e: any) {
            showToast(e?.message || 'Geçmiş verileri yüklenemedi', 'error');
            setHistory([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [searchTerm, triggerFilter, page]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm, triggerFilter]);

    const filteredHistory = history.filter(h => {
        const tetik = String(h.tetikleyici || '').toUpperCase();
        const calistiran = String(h.calistiran || '');
        if (triggerFilter.length > 0 && !triggerFilter.some(f => tetik.includes(f.toUpperCase()))) return false;
        if (searchTerm) {
            const q = searchTerm.toLocaleLowerCase('tr-TR');
            if (!String(h.tetikleyici || '').toLocaleLowerCase('tr-TR').includes(q) && !calistiran.toLocaleLowerCase('tr-TR').includes(q)) return false;
        }
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Tarama Geçmişi" subtitle="Geçmiş toplu ve münferit sorgulamaların denetim izi ve sorgu günlükleri" />
            <PageToolbar
                searchPlaceholder="Tetikleyici veya çalıştıran kullanıcı ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={history}
                        label="Filtrele"
                        onClear={() => {
                            setTriggerFilter([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'tetikleyici',
                                label: 'Tetikleyici Türü',
                                placeholder: 'Tüm Tetikleyiciler',
                                accessor: 'tetikleyici',
                                value: triggerFilter,
                                onChange: setTriggerFilter,
                                baseOptions: [
                                    { value: 'PERIYODIK', label: 'Periyodik Otomatik Portföy' },
                                    { value: 'MANUEL', label: 'Anlık Manuel Tarama' },
                                    { value: 'PEP_KONTROL', label: 'PEP Kontrolü' },
                                    { value: 'YENI_MUSTERI', label: 'Yeni Müşteri Entegrasyonu' },
                                    { value: 'LISTE_GUNCELLEME', label: 'Liste Güncelleme Taraması' },
                                ],
                                labelMap: {
                                    PERIYODIK: 'Periyodik Otomatik Portföy',
                                    MANUEL: 'Anlık Manuel Tarama',
                                    PEP_KONTROL: 'PEP Kontrolü',
                                    YENI_MUSTERI: 'Yeni Müşteri Entegrasyonu',
                                    LISTE_GUNCELLEME: 'Liste Güncelleme Taraması',
                                }
                            }
                        ]}
                    />
                }
            />

            <DataTable
                columns={[
                    {
                        key: 'tetikleyici',
                        header: 'Tetikleyici Türü',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-gray-100 text-gray-700 rounded-lg shrink-0">
                                    <Activity size={18} />
                                </div>
                                <span className="font-bold text-gray-900">{item.tetikleyici}</span>
                            </div>
                        )
                    },
                    {
                        key: 'taranan',
                        header: 'Taranan Kayıt',
                        width: '140px',
                        align: 'right',
                        render: (item: any) => (
                            <span className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 px-2.5 py-1 rounded">
                                {item.taranan?.toLocaleString('tr-TR')}
                            </span>
                        )
                    },
                    {
                        key: 'eslesme',
                        header: 'Eşleşme Uyarısı',
                        width: '140px',
                        align: 'center',
                        render: (item: any) => (
                            <StatusBadge value={item.eslesme > 0 ? 'İhlal' : 'Tamamlandı'} type="status" />
                        )
                    },
                    {
                        key: 'baslangic',
                        header: 'Zaman Damgası',
                        width: '160px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-600 tabular-nums">
                                <Clock size={13} className="text-gray-400" />
                                <span>{item.baslangic}</span>
                            </div>
                        )
                    },
                    {
                        key: 'sure',
                        header: 'İşlem Süresi',
                        width: '110px',
                        render: (item: any) => (
                            <span className="tabular-nums text-xs text-gray-500">{item.sure}</span>
                        )
                    },
                    {
                        key: 'calistiran',
                        header: 'Çalıştıran Kullanıcı / Servis',
                        width: '180px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                                <User size={14} className="text-gray-400" />
                                <span>{item.calistiran}</span>
                            </div>
                        )
                    }
                ]}
                data={filteredHistory}
                loading={loading}
                paginated={false}
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() || triggerFilter.length > 0)}
                onClearFilters={() => { setTriggerFilter([]); setSearchTerm(''); }}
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


export default function SanctionHistoryPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionHistoryPageContent />
        </RequireRole>
    );
}
