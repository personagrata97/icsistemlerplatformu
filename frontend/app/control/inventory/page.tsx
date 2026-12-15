'use client';
import RefreshButton from '@/components/ui/RefreshButton';
import PageHeader from '@/components/ui/PageHeader';

import React, { useState, useEffect } from 'react';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import LoadingState from '@/components/ui/LoadingState';
import Pagination from '@/components/ui/Pagination';
import { Layers, CheckCircle2, Sliders, Activity, Plus, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import RequireRole from '@/components/auth/RequireRole';
import { getUserErrorMessage } from '@/lib/error-utils';

function ControlInventoryPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [controlsList, setControlsList] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const [newControl, setNewControl] = useState({
        title: '',
        description: '',
        processName: 'Kredi Tahsis ve Operasyon',
        riskTitle: '',
        type: 'Önleyici',
        method: 'Otomatik',
        frequency: 'Sürekli',
        department: 'Kredi Operasyonları Müdürlüğü',
        status: 'Aktif'
    });

    const loadControls = async () => {
        setLoading(true);
        try {
            const res = await controlApi.getInventory({ status: statusFilter, search: searchTerm, page: 1, pageSize: 500 });
            setControlsList(res.items || res.data || []);
            setTotal(res.total || 0);
        } catch (error) {
            console.error('Kontrol envanteri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kontrol envanteri yüklenirken hata oluştu'), 'error');
            setControlsList([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setPage(1);
        loadControls();
    }, [statusFilter, searchTerm]);

    const handleAddControl = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newControl.title) {
            showToast('Kontrol başlığı girmek zorunludur.', 'warning');
            return;
        }

        setSubmitting(true);
        try {
            await controlApi.createControlItem(newControl);
            showToast('Yeni kontrol tanımı başarıyla veritabanına eklendi.', 'success');
            setIsAddModalOpen(false);
            setNewControl({
                title: '',
                description: '',
                processName: 'Kredi Tahsis ve Operasyon',
                riskTitle: '',
                type: 'Önleyici',
                method: 'Otomatik',
                frequency: 'Sürekli',
                department: 'Kredi Operasyonları Müdürlüğü',
                status: 'Aktif'
            });
            await loadControls();
        } catch (error) {
            console.error('Kontrol ekleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kontrol eklenirken hata oluştu'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const statusOptions = [
        { value: 'ALL', label: 'Tüm Durumlar' },
        { value: 'Aktif', label: 'Aktif Kontroller' },
        { value: 'Pasif', label: 'Pasif Kontroller' },
    ];

    const filteredControls = controlsList.filter(c =>
        typeFilter.length === 0 || (c.tur && typeFilter.includes(c.tur))
    );

    const effectiveControls = controlsList.filter(c => c.durum === 'Aktif' || c.durum === 'ETKİN').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Süreç & Kontrol Envanteri" subtitle="Tüm kurumsal süreçlerin, kontrol noktalarının ve risk kütüphanesinin yönetimi" />
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kontrol Envanteri"
                    value={controlsList.length}
                    icon={Layers}
                    color="blue"
                    infoTooltip="Sistemde kayıtlı toplam kontrol tanımı"
                />
                <StatCard
                    title="Aktif Kontroller"
                    value={effectiveControls}
                    icon={CheckCircle2}
                    color="emerald"
                    infoTooltip="Sistemde aktif olarak çalışan kontroller"
                />
                <StatCard
                    title="Gelişime Açık Kontroller"
                    value={controlsList.length - effectiveControls}
                    icon={Activity}
                    color="amber"
                    infoTooltip="Testlerde aksama tespit edilmiş kontroller"
                />
                <StatCard
                    title="Otomatik Kontrol Oranı"
                    value={`%${controlsList.length > 0 ? Math.round((controlsList.filter(c => c.yontem === 'Otomatik').length / controlsList.length) * 100) : 0}`}
                    icon={Sliders}
                    color="purple"
                    infoTooltip="Sistemsel otomatik olarak yürütülen kontrollerin oranı"
                />
            </div>

            {/* Page Toolbar */}
            <PageToolbar
                searchPlaceholder="Kontrol kodu, adı, süreç veya risk ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadControls}
                filters={
                    <DataFilterPanel
                        data={controlsList}
                        onClear={() => { setStatusFilter('ALL'); setTypeFilter([]); }}
                        fields={[
                            {
                                id: 'durum',
                                label: 'Durum',
                                accessor: 'durum',
                                value: statusFilter !== 'ALL' ? [statusFilter] : [],
                                onChange: (vals) => setStatusFilter(vals[vals.length - 1] || 'ALL'),
                                isMulti: false,
                                baseOptions: [
                                    { value: 'Aktif', label: 'Aktif' },
                                    { value: 'Pasif', label: 'Pasif' },
                                ],
                            },
                            {
                                id: 'tur',
                                label: 'Kontrol Türü',
                                accessor: 'tur',
                                value: typeFilter,
                                onChange: setTypeFilter,
                                baseOptions: [
                                    { value: 'Önleyici', label: 'Önleyici' },
                                    { value: 'Tespit Edici', label: 'Tespit Edici' },
                                    { value: 'Düzeltici', label: 'Düzeltici' },
                                ],
                            },
                        ]}
                    />
                }
                rightActions={
                    <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => setIsAddModalOpen(true)}>
                        Yeni Kontrol Tanımla
                    </Button>
                }
            />

            {/* DataTable */}
            {loading ? (
                <LoadingState message="Gerçek kontrol envanteri yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        {
                            key: 'kod',
                            header: 'Kontrol Kodu',
                            width: '160px',
                            render: (item: any) => <CodeBadge code={item.kod} />
                        },
                        {
                            key: 'ad',
                            header: 'Kontrol Tanımı & Süreç',
                            sortable: true,
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-gray-900 text-sm">{item.ad}</div>
                                    <div className="text-xs text-gray-500 mt-0.5">Süreç: {item.surec} • Birim: {item.birim}</div>
                                </div>
                            )
                        },
                        {
                            key: 'tur',
                            header: 'Tür & Yöntem',
                            width: '180px',
                            render: (item: any) => (
                                <div className="text-xs text-gray-700 space-y-0.5">
                                    <div className="font-semibold text-blue-900">{item.tur}</div>
                                    <div className="text-[10px] text-gray-500">{item.yontem} ({item.siklik})</div>
                                </div>
                            )
                        },
                        {
                            key: 'durum',
                            header: 'Durum',
                            width: '140px',
                            render: (item: any) => <StatusBadge value={item.durum} type="status" />
                        }
                    ]}
                    data={filteredControls}
                    searchTerm={searchTerm}
                    hasActiveFilters={statusFilter !== 'ALL' || typeFilter.length > 0}
                    onClearFilters={() => { setSearchTerm(''); setStatusFilter('ALL'); setTypeFilter([]); }}
                    rowKey="id"
                    paginated={true}
                    itemsPerPage={10}
                />
            )}

            {/* Modal: Yeni Kontrol Tanımla */}
            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Yeni Kontrol Tanımı Ekle"
                size="lg"
            >
                <form onSubmit={handleAddControl} className="space-y-4 text-xs">
                    <FormInput
                        label="Kontrol Adı / Tanımı"
                        required
                        placeholder="Örn: Kredi Tahsis Yetki Limitlerinin Sistemsel Kısıtlanması Kontrolü"
                        value={newControl.title}
                        onChange={(e) => setNewControl({ ...newControl, title: e.target.value })}
                    />

                    <div className="grid grid-cols-2 gap-4">
                        <FormInput
                            label="İlişkili Süreç"
                            value={newControl.processName}
                            onChange={(e) => setNewControl({ ...newControl, processName: e.target.value })}
                        />
                        <FormInput
                            label="Sorumlu Birim"
                            value={newControl.department}
                            onChange={(e) => setNewControl({ ...newControl, department: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        <div>
                            <CustomSelect
                                label="Kontrol Türü"
                                options={[
                                    { value: 'Önleyici', label: 'Önleyici' },
                                    { value: 'Tespit Edici', label: 'Tespit Edici' },
                                    { value: 'Düzeltici', label: 'Düzeltici' },
                                ]}
                                value={newControl.type}
                                onChange={(val: any) => setNewControl({ ...newControl, type: Array.isArray(val) ? val[0] : val })}
                            />
                        </div>
                        <div>
                            <CustomSelect
                                label="Uygulama Yöntemi"
                                options={[
                                    { value: 'Otomatik', label: 'Otomatik (Sistemsel)' },
                                    { value: 'Elle', label: 'Manuel (Elle)' },
                                    { value: 'Yarı Otomatik', label: 'Yarı Otomatik' },
                                ]}
                                value={newControl.method}
                                onChange={(val: any) => setNewControl({ ...newControl, method: Array.isArray(val) ? val[0] : val })}
                            />
                        </div>
                        <div>
                            <CustomSelect
                                label="Kontrol Sıklığı"
                                options={[
                                    { value: 'Sürekli', label: 'Sürekli (Anlık)' },
                                    { value: 'Günlük', label: 'Günlük' },
                                    { value: 'Haftalık', label: 'Haftalık' },
                                    { value: 'Aylık', label: 'Aylık' },
                                ]}
                                value={newControl.frequency}
                                onChange={(val: any) => setNewControl({ ...newControl, frequency: Array.isArray(val) ? val[0] : val })}
                            />
                        </div>
                    </div>

                    <FormTextarea
                        label="Bağlı Risk Açıklaması"
                        rows={2}
                        placeholder="Bu kontrolün azaltmayı hedeflediği ana operasyonel/mali risk..."
                        value={newControl.riskTitle}
                        onChange={(e) => setNewControl({ ...newControl, riskTitle: e.target.value })}
                    />

                    <div className="flex justify-end gap-2 pt-2 border-t">
                        <Button type="button" variant="secondary" onClick={() => setIsAddModalOpen(false)}>İptal</Button>
                        <Button type="submit" variant="primary" isLoading={submitting}>Veritabanına Kaydet</Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}

export default function ControlInventoryPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'CONTROL_ADMIN', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'SUPER_ADMIN']}>
            <ControlInventoryPageContent />
        </RequireRole>
    );
}
