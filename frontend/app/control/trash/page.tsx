'use client';
import PageHeader from '@/components/ui/PageHeader';

import React, { useState, useEffect, useCallback } from 'react';
import { Trash2, RotateCcw, AlertTriangle, Eye, ShieldX } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import ConfirmModal from '@/components/ConfirmModal';
import DateDisplay from '@/components/ui/DateDisplay';
import CodeBadge from '@/components/ui/CodeBadge';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import LoadingState from '@/components/ui/LoadingState';
import { useToast } from '@/components/Toast';
import RequireRole from '@/components/auth/RequireRole';
import { usePageTitle } from '@/context/PageTitleContext';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import { controlApi } from '@/lib/control-api';

interface TrashItem {
    id: string;
    entityType: 'control' | 'test' | 'deficiency' | 'assessment';
    type: string;
    code: string;
    title: string;
    deletedBy: string;
    deletedAt: string;
    reason: string;
}

const ENTITY_LABELS: Record<string, string> = {
    control: 'Kontrol Noktası',
    test: 'Kontrol Testi',
    deficiency: 'Kontrol Eksikliği',
    assessment: 'Öz Değerlendirme (RCSA)',
};

function ControlTrashPageContent() {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const { setTitle, setSubtitle } = usePageTitle();
    const isManager = checkRole(hasRole, ROLES.CONTROL_MANAGER);

    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState<string[]>([]);
    const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
    const [selectedItem, setSelectedItem] = useState<TrashItem | null>(null);
    const [confirmRestore, setConfirmRestore] = useState<{ isOpen: boolean; item: TrashItem | null }>({ isOpen: false, item: null });
    const [confirmPermanentDelete, setConfirmPermanentDelete] = useState<{ isOpen: boolean; item: TrashItem | null }>({ isOpen: false, item: null });
    const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);

    useEffect(() => {
        setTitle('Geri Dönüşüm Kutusu');
        setSubtitle('Silinen iç kontrol kayıtları ve geri yükleme merkezi');
    }, [setTitle, setSubtitle]);

    const loadTrash = useCallback(async () => {
        setLoading(true);
        try {
            const data = await controlApi.getTrash();
            setTrashItems(Array.isArray(data) ? data : []);
        } catch (err: any) {
            showToast(err?.message || 'Geri dönüşüm kutusu verileri yüklenemedi.', 'error');
            setTrashItems([]);
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadTrash();
    }, [loadTrash]);

    const handleRestore = async (item: TrashItem) => {
        try {
            await controlApi.restoreTrashItem(item.entityType, item.id);
            setConfirmRestore({ isOpen: false, item: null });
            showToast(`${item.code} başarıyla geri yüklendi.`, 'success');
            await loadTrash();
        } catch (err: any) {
            showToast(err?.message || 'Geri yükleme başarısız oldu.', 'error');
        }
    };

    const handlePermanentDelete = async (item: TrashItem) => {
        if (!isManager) {
            setConfirmPermanentDelete({ isOpen: false, item: null });
            showToast('Kalıcı silme yetkisi yalnızca yöneticilere aittir.', 'error');
            return;
        }
        try {
            await controlApi.permanentDeleteTrashItem(item.entityType, item.id);
            setConfirmPermanentDelete({ isOpen: false, item: null });
            showToast(`${item.code} kalıcı olarak silindi.`, 'success');
            await loadTrash();
        } catch (err: any) {
            showToast(err?.message || 'Kalıcı silme başarısız oldu.', 'error');
        }
    };

    const handleEmptyTrash = async () => {
        if (!isManager) {
            setShowEmptyConfirm(false);
            showToast('Kalıcı temizleme yetkisi yalnızca yöneticilere aittir.', 'error');
            return;
        }
        try {
            await controlApi.emptyTrash();
            setShowEmptyConfirm(false);
            showToast('Geri dönüşüm kutusu tamamen boşaltıldı.', 'success');
            await loadTrash();
        } catch (err: any) {
            showToast(err?.message || 'Geri dönüşüm kutusu boşaltılamadı.', 'error');
        }
    };

    const typeOptions = Object.entries(ENTITY_LABELS).map(([value, label]) => ({ value, label }));

    const filteredItems = trashItems.filter(item => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !item.title.toLocaleLowerCase('tr-TR').includes(q) && !item.code.toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (filterType.length > 0 && !filterType.includes(item.entityType)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Geri Dönüşüm Kutusu" subtitle="Silinen iç kontrol kayıtları ve geri yükleme merkezi" />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Silinen Kayıt"
                    value={trashItems.length}
                    icon={Trash2}
                    color="rose"
                    active={filterType.length === 0}
                    onClick={() => setFilterType([])}
                />
                <StatCard
                    title="Kontrol Noktaları"
                    value={trashItems.filter(t => t.entityType === 'control').length}
                    icon={ShieldX}
                    color="blue"
                    active={filterType.length === 1 && filterType[0] === 'control'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'control' ? [] : ['control'])}
                />
                <StatCard
                    title="Test Kayıtları"
                    value={trashItems.filter(t => t.entityType === 'test').length}
                    icon={Trash2}
                    color="emerald"
                    active={filterType.length === 1 && filterType[0] === 'test'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'test' ? [] : ['test'])}
                />
                <StatCard
                    title="Eksiklik Kayıtları"
                    value={trashItems.filter(t => t.entityType === 'deficiency').length}
                    icon={AlertTriangle}
                    color="amber"
                    active={filterType.length === 1 && filterType[0] === 'deficiency'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'deficiency' ? [] : ['deficiency'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Kayıt adı veya kodu ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadTrash}
                filters={
                    <DataFilterPanel
                        data={trashItems}
                        onClear={() => setFilterType([])}
                        fields={[
                            {
                                id: 'entityType',
                                label: 'Kayıt Türü',
                                accessor: 'entityType',
                                value: filterType,
                                onChange: setFilterType,
                                baseOptions: typeOptions,
                                labelMap: ENTITY_LABELS,
                            },
                        ]}
                    />
                }
                rightActions={
                    isManager ? (
                        <Button variant="danger" leftIcon={<Trash2 size={16} />} onClick={() => setShowEmptyConfirm(true)} disabled={trashItems.length === 0}>
                            Geri Dönüşüm Kutusunu Boşalt
                        </Button>
                    ) : undefined
                }
            />

            {loading ? (
                <LoadingState message="Silinmiş kontrol kayıtları yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'code', header: 'Kayıt Kodu', width: '150px', render: (item: any) => <CodeBadge code={item.code}/> },
                        { key: 'type', header: 'Tür', width: '180px', render: (item: any) => (
                            <Badge variant="secondary" size="sm">
                                {ENTITY_LABELS[item.entityType] || item.type}
                            </Badge>
                        ) },
                        { key: 'title', header: 'Kayıt Başlığı & Silme Nedeni', sortable: true, render: (item: any) => (
                            <div>
                                <div className="font-bold text-slate-900 text-xs">{item.title}</div>
                                <div className="text-[11px] text-slate-500 font-medium mt-0.5">Neden: {item.reason} • Silen: {item.deletedBy}</div>
                            </div>
                        ) },
                        { key: 'deletedAt', header: 'Silinme Tarihi', type: 'date' as any, width: '160px' },
                        { key: 'actions', header: 'İşlemler', width: '130px', render: (item: any) => (
                            <TableActions
                                items={[
                                    { label: 'Detayları Görüntüle', icon: <Eye size={14} />, onClick: () => setSelectedItem(item) },
                                    { label: 'Geri Yükle', icon: <RotateCcw size={14} />, onClick: () => setConfirmRestore({ isOpen: true, item }) },
                                    ...(isManager ? [{ label: 'Kalıcı Sil', icon: <Trash2 size={14} />, onClick: () => setConfirmPermanentDelete({ isOpen: true, item }), variant: 'danger' as any }] : []),
                                ]}
                            />
                        ) }
                    ]}
                    data={filteredItems}
                    searchTerm={searchTerm}
                    onClearFilters={() => { setSearchTerm(''); setFilterType([]); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            {selectedItem && (
                <Modal
                    isOpen={!!selectedItem}
                    onClose={() => setSelectedItem(null)}
                    title={`Silinen Kayıt Detayı - ${selectedItem.code}`}
                    size="lg"
                    footer={
                        <ModalFooter
                            onCancel={() => setSelectedItem(null)}
                            cancelText="Kapat"
                            onSubmit={() => {
                                setConfirmRestore({ isOpen: true, item: selectedItem });
                                setSelectedItem(null);
                            }}
                            submitText="Geri Yükle"
                        />
                    }
                >
                    <div className="space-y-4 text-xs">
                        <div className="bg-rose-50/60 p-4 rounded-xl border border-rose-200/80 space-y-2">
                            <h4 className="font-bold text-sm text-slate-900">{selectedItem.title}</h4>
                            <StatusBadge value={ENTITY_LABELS[selectedItem.entityType] || selectedItem.type} type="status" />
                        </div>
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Silen Kullanıcı', value: selectedItem.deletedBy },
                                { label: 'Silme Nedeni', value: selectedItem.reason },
                                { label: 'Silinme Tarihi', value: <DateDisplay value={selectedItem.deletedAt} format="datetime" className="font-bold text-slate-900" />, colSpan: 2 },
                            ]}
                        />
                    </div>
                </Modal>
            )}

            <ConfirmModal
                isOpen={confirmRestore.isOpen}
                onClose={() => setConfirmRestore({ isOpen: false, item: null })}
                onConfirm={() => confirmRestore.item && handleRestore(confirmRestore.item)}
                title="Kaydı Geri Yükle"
                message={`${confirmRestore.item?.code} kaydını geri yüklemek istediğinize emin misiniz?`}
                confirmText="Evet, Geri Yükle"
                type="info"
            />
            <ConfirmModal
                isOpen={confirmPermanentDelete.isOpen}
                onClose={() => setConfirmPermanentDelete({ isOpen: false, item: null })}
                onConfirm={() => confirmPermanentDelete.item && handlePermanentDelete(confirmPermanentDelete.item)}
                title="Kaydı Kalıcı Olarak Sil"
                message={`${confirmPermanentDelete.item?.code} kaydı veritabanından kalıcı olarak silinecektir. Bu işlem geri alınamaz.`}
                confirmText="Kalıcı Sil"
                type="danger"
            />
            <ConfirmModal
                isOpen={showEmptyConfirm}
                onClose={() => setShowEmptyConfirm(false)}
                onConfirm={handleEmptyTrash}
                title="Geri Dönüşüm Kutusunu Boşalt"
                message="Geri dönüşüm kutusundaki tüm mühürsüz kayıtlar kalıcı olarak silinecektir. Emin misiniz?"
                confirmText="Tümünü Sil"
                type="danger"
            />
        </div>
    );
}

export default function ControlTrashPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlTrashPageContent />
        </RequireRole>
    );
}
