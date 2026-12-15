'use client';
import PageHeader from '@/components/ui/PageHeader';
import FormTextarea from '@/components/ui/FormTextarea';
import RequireRole from '@/components/auth/RequireRole';


import { useState, useEffect } from 'react';
import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { ShieldAlert, CheckCircle, XCircle, AlertOctagon, Calendar } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import { sanctionApi } from '@/lib/sanction-api';
import { formatDate } from '@/lib/audit-utils';
import Pagination from '@/components/ui/Pagination';

function SanctionResultsPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedMatch, setSelectedMatch] = useState<any>(null);
    const [reason, setReason] = useState('');
    const [matches, setMatches] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const apiStatus = statusFilter.length === 1 ? statusFilter[0] : 'ALL';
            const data = await sanctionApi.getMatches({ search: searchTerm, status: apiStatus, page, pageSize });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setTotal(data?.total || items.length || 0);
            setMatches(items.map((m: any) => ({
                id: m.id,
                musteriAd: m.musteriAd || m.musteri?.ad_soyad || 'Müşteri Kaydı',
                tckn: m.tckn || (m.musteri?.tckn ? `***${String(m.musteri.tckn).slice(-4)}` : '-'),
                liste: m.liste || m.entity?.list?.ad || 'MASAK / OFAC Listesi',
                skor: m.skor ?? 0,
                durum: m.durum || 'ACIK',
                tarih: m.tarih || (m.created_at ? new Date(m.created_at).toISOString().split('T')[0] : formatDate(new Date()))
            })));
        } catch (e: any) {
            showToast(e?.message || 'Eşleşmeler yüklenirken hata oluştu', 'error');
            setMatches([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [searchTerm, statusFilter, page]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm, statusFilter]);

    const handleDecide = async (status: 'YANLIS_ESLESME' | 'DOGRULANDI') => {
        if (!selectedMatch) return;
        if (!reason.trim()) {
            showToast('Karar gerekçesi yazılması zorunludur.', 'warning');
            return;
        }
        try {
            await sanctionApi.decideMatch(selectedMatch.id, status, reason.trim());
            showToast(
                `Karar başarıyla kaydedildi: ${status === 'DOGRULANDI' ? 'Eşleşme Doğrulandı (Malvarlığı Dondurma Süreci Başlatıldı)' : 'Yanlış Eşleşme Olarak Kapatıldı'}`,
                status === 'DOGRULANDI' ? 'error' : 'success'
            );
            setSelectedMatch(null);
            setReason('');
            loadData();
        } catch (e: any) {
            showToast(e?.message || 'Karar kaydedilemedi', 'error');
        }
    };

    const filteredMatches = matches.filter(m => {
        if (statusFilter.length > 0 && !statusFilter.includes(m.durum)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !(m.musteriAd || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        return true;
    });

    const handleCreateFinding = async (item: any) => {
        try {
            await sanctionApi.createFindingFromMatch(item.id);
            showToast('Uyum eksikliği kaydı oluşturuldu ve Teftiş Kuruluna bildirim iletildi.', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Uyum kaydı oluşturulurken hata oluştu.', 'error');
        }
    };

    const handleClearAll = () => {
        setSearchTerm('');
        setStatusFilter([]);
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Eşleşme & Çakışma Yönetimi" subtitle="Tarama sonucu oluşan aday çakışmaların (Match) inceleme, onay ve karar süreçleri" />
            <PageToolbar
                searchPlaceholder="Müşteri adına göre ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={matches}
                        onClear={handleClearAll}
                        fields={[
                            {
                                id: 'durum',
                                label: 'Karar Durumu',
                                accessor: 'durum',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                labelMap: {
                                    ACIK: 'Kritik Uyarular',
                                    INCELEMEDE: 'İncelemedekiler',
                                    YANLIS_ESLESME: 'Yanlış Eşleşme (Kapatılan)',
                                    DOGRULANDI: 'Doğrulandı (Dondurulan)',
                                },
                            },
                        ]}
                    />
                }
            />

            <DataTable
                columns={[
                    { key: 'musteriAd', header: 'Müşteri Ad Soyad', sortable: true },
                    { key: 'tckn', header: 'TCKN / Kimlik', width: '130px' },
                    { key: 'liste', header: 'Tespit Edilen Yaptırım Listesi' },
                    {
                        key: 'skor',
                        header: 'Eşleşme Skoru',
                        width: '130px',
                        render: (item: any) => (
                            <StatusBadge value={item.skor >= 95 ? 'KRİTİK' : 'ORTA'} type="risk" />
                        )
                    },
                    {
                        key: 'durum',
                        header: 'Durum',
                        width: '150px',
                        render: (item: any) => (
                            <StatusBadge
                                value={
                                    item.durum === 'ACIK'
                                        ? 'Kritik'
                                        : item.durum === 'DOGRULANDI'
                                            ? 'Doğrulandı'
                                            : item.durum === 'INCELEMEDE'
                                                ? 'İnceleniyor'
                                                : 'Yanlış Eşleşme'
                                }
                                type={item.durum === 'ACIK' || item.durum === 'DOGRULANDI' ? 'risk' : 'status'}
                            />
                        )
                    },
                    {
                        key: 'tarih',
                        header: 'Tarih',
                        width: '130px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-600 tabular-nums">
                                <Calendar size={13} className="text-gray-400" />
                                <span>{formatDate(item.tarih)}</span>
                            </div>
                        )
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        width: '190px',
                        align: 'center',
                        render: (item: any) => (
                            <div className="flex gap-2 justify-center">
                                {(item.durum === 'ACIK' || item.durum === 'INCELEMEDE') && (
                                    <Button size="sm" variant="secondary" onClick={() => setSelectedMatch(item)}>İncele & Karar</Button>
                                )}
                                {item.durum === 'DOGRULANDI' && (
                                    <Button size="sm" variant="danger" onClick={() => handleCreateFinding(item)}>Uyum Kaydı Aç</Button>
                                )}
                                {item.durum !== 'ACIK' && item.durum !== 'INCELEMEDE' && item.durum !== 'DOGRULANDI' && (
                                    <span className="text-xs text-gray-500">İşlem Yok</span>
                                )}
                            </div>
                        )
                    }
                ]}
                data={filteredMatches}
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

            {selectedMatch && (
                <Modal
                    isOpen={!!selectedMatch}
                    onClose={() => setSelectedMatch(null)}
                    title={`Yaptırım Eşleşme Karar Ekranı — ${selectedMatch.musteriAd}`}
                    size="md"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button variant="secondary" leftIcon={<XCircle size={16} />} onClick={() => handleDecide('YANLIS_ESLESME')}>
                                Yanlış Eşleşme (Kapat)
                            </Button>
                            <Button variant="danger" leftIcon={<AlertOctagon size={16} />} onClick={() => handleDecide('DOGRULANDI')}>
                                Doğrula & Dondurma Süreci Başlat
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-sm text-gray-700">
                        <div className="p-3 bg-red-50 text-red-800 rounded-lg border border-red-200">
                            <strong>Dikkat:</strong> MASAK ve 6415 sayılı Kanun gereği kararsız bırakılan uyarılarda kurum yükümlü tutulur. Karar gerekçesi denetim izine otomatik yazılır.
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div><strong>Müşteri:</strong> {selectedMatch.musteriAd}</div>
                            <div><strong>Hedef Liste:</strong> {selectedMatch.liste}</div>
                            <div><strong>Skor:</strong> %{selectedMatch.skor}</div>
                            <div><strong>Tarih:</strong> {formatDate(selectedMatch.tarih)}</div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Karar Gerekçesi (Zorunlu)</label>
                            <FormTextarea
                                className="form-input text-xs"
                                rows={3}
                                placeholder="Eşleşmenin doğrulama veya yanlış eşleşme gerekçesini giriniz..."
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            ></FormTextarea>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}


export default function SanctionResultsPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionResultsPageContent />
        </RequireRole>
    );
}
