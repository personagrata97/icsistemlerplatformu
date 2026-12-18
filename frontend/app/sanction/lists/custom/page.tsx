'use client';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';


import PageToolbar from '@/components/ui/PageToolbar';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import StatusBadge from '@/components/ui/StatusBadge';
import { ShieldAlert, User, Building2, Plus, Calendar } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import { sanctionApi } from '@/lib/sanction-api';
import { formatDate } from '@/lib/audit-utils';

function CustomListPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [tckn, setTckn] = useState('');
    const [reason, setReason] = useState('');

    const [records, setRecords] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await sanctionApi.getListEntities('INTERNAL_BLACK_LIST', searchTerm, { page, pageSize });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setTotal(data?.total ?? items.length ?? 0);
            setRecords(items.map((d: any) => ({
                id: d.id,
                musteriAd: d.adSoyad,
                tur: d.tur || 'GERCEK',
                tckn: d.kimlikNo || 'Bilinmiyor',
                gerekce: d.aciklama || 'Uyum Birimi Kararı',
                ekleyen: d.ekleyen || 'Uyum Birimi',
                tarih: d.created_at ? new Date(d.created_at).toISOString().split('T')[0] : formatDate(new Date())
            })));
        } catch (e: any) {
            showToast(e?.message || 'Dahili kara liste yüklenemedi', 'error');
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
    }, [searchTerm, typeFilter]);

    const handleAddRecord = async () => {
        if (!name || !tckn) {
            showToast('Lütfen kişi/kurum adı ve TCKN/VKN alanlarını doldurunuz.', 'warning');
            return;
        }
        try {
            await sanctionApi.createCustomEntity({ adSoyad: name, tckn, gerekce: reason });
            showToast('Yeni dahili yasaklı kaydı veritabanına kaydedildi.', 'success');
            setIsAddModalOpen(false);
            setName('');
            setTckn('');
            setReason('');
            loadData();
        } catch (e: any) {
            showToast(e?.message || 'Dahili yasaklı kaydı veritabanına kaydedilemedi.', 'error');
        }
    };

    const filteredRecords = records.filter(r => {
        if (typeFilter.length > 0 && !typeFilter.includes(r.tur)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !String(r.musteriAd || '').toLocaleLowerCase('tr-TR').includes(q) && !String(r.tckn || '').includes(searchTerm)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Özel Kurum Kara Listesi" subtitle="Şirketimize özel kara liste, yasaklı şirketler ve iç izleme kayıtları" />
            <PageToolbar
                searchPlaceholder="Kişi/kurum adı veya TCKN/VKN ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={records}
                        onClear={() => setTypeFilter([])}
                        fields={[
                            {
                                id: 'tur',
                                label: 'Müşteri Türü',
                                accessor: 'tur',
                                value: typeFilter,
                                onChange: setTypeFilter,
                                baseOptions: [
                                    { value: 'GERCEK', label: 'Gerçek Kişi' },
                                    { value: 'TUZEL', label: 'Tüzel Kişi / Şirket' },
                                ],
                                labelMap: {
                                    GERCEK: 'Gerçek Kişi',
                                    TUZEL: 'Tüzel Kişi / Şirket',
                                },
                            },
                        ]}
                    />
                }
                showAddButton={true}
                onAddClick={() => setIsAddModalOpen(true)}
                addButtonText="Yeni Kayıt Ekle"
            />

            <DataTable
                columns={[
                    {
                        key: 'musteriAd',
                        header: 'Kişi / Kurum Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-red-50 text-red-600 rounded-lg shrink-0">
                                    {item.tur === 'TUZEL' ? <Building2 size={18} /> : <User size={18} />}
                                </div>
                                <div>
                                    <span className="font-bold text-gray-900 block">{item.musteriAd}</span>
                                    <span className="text-[11px] text-gray-400 tabular-nums">{item.tur === 'TUZEL' ? 'Tüzel Kişi' : 'Gerçek Kişi'}</span>
                                </div>
                            </div>
                        )
                    },
                    {
                        key: 'tckn',
                        header: 'TCKN / VKN',
                        width: '150px',
                        render: (item: any) => (
                            <code className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-md">
                                {item.tckn}
                            </code>
                        )
                    },
                    {
                        key: 'gerekce',
                        header: 'Yasaklama Gerekçesi',
                        render: (item: any) => (
                            <span className="text-xs text-gray-700 font-medium">{item.gerekce}</span>
                        )
                    },
                    {
                        key: 'ekleyen',
                        header: 'Ekleme Yapan',
                        width: '160px',
                        render: (item: any) => (
                            <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                                <User size={14} className="text-gray-400" />
                                <span>{item.ekleyen}</span>
                            </div>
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
                    }
                ]}
                data={filteredRecords}
                loading={loading}
                paginated={false}
                rowKey="id"
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() || typeFilter.length > 0)}
                onClearFilters={() => { setTypeFilter([]); setSearchTerm(''); }}
            />
            <Pagination
                currentPage={page}
                totalItems={total}
                itemsPerPage={pageSize}
                onPageChange={setPage}
            />

            {/* Modal for adding record */}
            {isAddModalOpen && (
                <Modal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                    title="Yeni Dahili Yasaklı Kaydı Ekle"
                    size="md"
                    footer={
                        <div className="flex justify-end gap-3 w-full">
                            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>Vazgeç</Button>
                            <Button variant="primary" leftIcon={<Plus size={16} />} onClick={handleAddRecord}>Kaydet ve Listeye Ekle</Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-sm">
                        <FormInput
                            label="Kişi / Kurum Adı"
                            required
                            placeholder="Örn: Ahmet Yılmaz veya ABC Ltd."
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                        <FormInput
                            label="TCKN veya Vergi Kimlik No"
                            required
                            placeholder="Örn: 10928374652"
                            value={tckn}
                            onChange={(e) => setTckn(e.target.value)}
                            inputClassName="tabular-nums"
                        />
                        <FormTextarea
                            label="Yasaklama Gerekçesi / Rapor Referansı"
                            rows={3}
                            placeholder="Gerekçe ve uyum inceleme / karar numarasını belirtiniz..."
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                </Modal>
            )}
        </div>
    );
}


export default function CustomListPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <CustomListPageContent />
        </RequireRole>
    );
}
