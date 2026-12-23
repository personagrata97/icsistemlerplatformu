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
import { useToast } from '@/components/Toast';
import RequireRole from '@/components/auth/RequireRole';
import { useRiskTitle } from '@/context/RiskTitleContext';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import { riskApi } from '@/lib/risk-api';

type TrashItemType = 'limit' | 'senaryo' | 'sozlesme' | 'dokuman';

interface TrashItem {
    id: string;
    type: TrashItemType;
    title: string;
    deletedBy: string;
    deletedAt: string;
    reason: string;
    originalStatus: string;
}

const TYPE_LABELS: Record<TrashItemType, string> = {
    limit: 'Risk Limit Aşımı',
    senaryo: 'Stres Testi Senaryosu',
    sozlesme: 'Sözleşme Analiz Kaydı',
    dokuman: 'Mevzuat & Yöntem Dokümanı',
};

const TYPE_COLORS: Record<TrashItemType, string> = {
    limit: 'bg-rose-100 text-rose-800',
    senaryo: 'bg-slate-100 text-slate-700',
    sozlesme: 'bg-slate-100 text-slate-700',
    dokuman: 'bg-purple-100 text-purple-800',
};

function RiskTrashPageContent() {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const { setTitle, setSubtitle } = useRiskTitle();
    const isManager = checkRole(hasRole, ROLES.RISK_MANAGER);

    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState<string[]>([]);
    const [selectedItem, setSelectedItem] = useState<TrashItem | null>(null);
    const [confirmRestore, setConfirmRestore] = useState<{ isOpen: boolean; item: TrashItem | null }>({ isOpen: false, item: null });
    const [confirmPermanentDelete, setConfirmPermanentDelete] = useState<{ isOpen: boolean; item: TrashItem | null }>({ isOpen: false, item: null });
    const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);
    const [trashItems, setTrashItems] = useState<TrashItem[]>([]);

    useEffect(() => {
        setTitle('Geri Dönüşüm Kutusu');
        setSubtitle('Silinen risk kayıtları ve geri yükleme merkezi');
    }, [setTitle, setSubtitle]);

    const loadTrash = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await riskApi.getTrash();
            const list = Array.isArray(raw) ? raw : [];
            setTrashItems(
                list.map((item: any) => ({
                    id: item.id,
                    type: (['limit', 'senaryo', 'sozlesme', 'dokuman'].includes(item.type) ? item.type : 'limit') as TrashItemType,
                    title: item.title || item.id,
                    deletedBy: item.deletedBy || 'Sistem',
                    deletedAt: item.deletedAt || new Date().toISOString(),
                    reason: item.reason || 'Arşivlendi',
                    originalStatus: item.originalStatus || 'ARCHIVED',
                })),
            );
        } catch (err: any) {
            showToast(err?.message || 'Geri dönüşüm kutusu yüklenemedi.', 'error');
            setTrashItems([]);
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadTrash();
    }, [loadTrash]);

    const handleRestore = async (item: TrashItem) => {
        if (!isManager) {
            showToast('Geri yükleme yetkisi yalnızca yöneticilere aittir.', 'error');
            return;
        }
        try {
            await riskApi.restoreTrashItem(item.type, item.id);
            setConfirmRestore({ isOpen: false, item: null });
            showToast(`${item.id} - ${TYPE_LABELS[item.type]} başarıyla geri yüklendi.`, 'success');
            await loadTrash();
        } catch (err: any) {
            showToast(err?.message || 'Geri yükleme başarısız oldu.', 'error');
        }
    };

    const handlePermanentDelete = async (item: TrashItem) => {
        if (!isManager) {
            showToast('Kalıcı silme yetkisi yalnızca yöneticilere aittir.', 'error');
            return;
        }
        try {
            await riskApi.permanentDeleteTrashItem(item.type, item.id);
            setConfirmPermanentDelete({ isOpen: false, item: null });
            showToast(`${item.id} kalıcı olarak silindi (geri alınamaz).`, 'success');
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
            await riskApi.emptyTrash();
            setShowEmptyConfirm(false);
            showToast('Geri dönüşüm kutusu tamamen boşaltıldı.', 'success');
            await loadTrash();
        } catch (err: any) {
            showToast(err?.message || 'Geri dönüşüm kutusu boşaltılamadı.', 'error');
        }
    };

    const typeOptions = Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }));

    const filteredItems = trashItems.filter((item) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !item.title.toLocaleLowerCase('tr-TR').includes(q) && !item.id.toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (filterType.length > 0 && !filterType.includes(item.type)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Geri Dönüşüm Kutusu" subtitle="Silinen risk senaryoları ve arşiv kayıtları" />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Silinen Kayıt"
                    value={trashItems.length}
                    icon={Trash2}
                    tone="neutral"
                    active={filterType.length === 0}
                    onClick={() => setFilterType([])}
                />
                <StatCard
                    title="Limit Aşımları"
                    value={trashItems.filter((t) => t.type === 'limit').length}
                    icon={ShieldX}
                    tone="critical"
                    active={filterType.length === 1 && filterType[0] === 'limit'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'limit' ? [] : ['limit'])}
                />
                <StatCard
                    title="Senaryo Kayıtları"
                    value={trashItems.filter((t) => t.type === 'senaryo').length}
                    icon={Trash2}
                    tone="warning"
                    active={filterType.length === 1 && filterType[0] === 'senaryo'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'senaryo' ? [] : ['senaryo'])}
                />
                <StatCard
                    title="Sözleşme Kayıtları"
                    value={trashItems.filter((t) => t.type === 'sozlesme').length}
                    icon={AlertTriangle}
                    tone="info"
                    active={filterType.length === 1 && filterType[0] === 'sozlesme'}
                    onClick={() => setFilterType(filterType.length === 1 && filterType[0] === 'sozlesme' ? [] : ['sozlesme'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Risk kayıt adı veya kodu ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadTrash}
                filters={
                    <DataFilterPanel
                        data={trashItems}
                        onClear={() => setFilterType([])}
                        fields={[
                            {
                                id: 'type',
                                label: 'Kayıt Türü',
                                accessor: 'type',
                                value: filterType,
                                onChange: setFilterType,
                                baseOptions: typeOptions,
                                labelMap: TYPE_LABELS,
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

            <DataTable
                loading={loading}
                columns={[
                    { key: 'id', header: 'Kayıt Kodu', width: '150px', render: (item: TrashItem) => <CodeBadge code={item.id}/> },
                    {
                        key: 'type',
                        header: 'Tür',
                        width: '170px',
                        render: (item: TrashItem) => (
                            <Badge
                                variant={item.type === 'limit' ? 'danger' : item.type === 'dokuman' ? 'info' : 'secondary'}
                                size="sm"
                            >
                                {TYPE_LABELS[item.type] || item.type}
                            </Badge>
                        ),
                    },
                    {
                        key: 'title',
                        header: 'Kayıt Başlığı & Silme Nedeni',
                        sortable: true,
                        render: (item: TrashItem) => (
                            <div>
                                <div className="font-bold text-slate-900 text-xs">{item.title}</div>
                                <div className="text-[11px] text-slate-500 font-medium mt-0.5">Neden: {item.reason} • Silen: {item.deletedBy}</div>
                            </div>
                        ),
                    },
                    { key: 'deletedAt', header: 'Silinme Tarihi', type: 'date' as any, width: '160px' },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        width: '130px',
                        render: (item: TrashItem) => (
                            <TableActions
                                items={[
                                    { label: 'Detayları Görüntüle', icon: <Eye size={14} />, onClick: () => setSelectedItem(item) },
                                    ...(isManager
                                        ? [
                                              { label: 'Geri Yükle', icon: <RotateCcw size={14} />, onClick: () => setConfirmRestore({ isOpen: true, item }) },
                                              { label: 'Kalıcı Sil', icon: <Trash2 size={14} />, onClick: () => setConfirmPermanentDelete({ isOpen: true, item }), variant: 'danger' as const },
                                          ]
                                        : []),
                                ]}
                            />
                        ),
                    },
                ]}
                data={filteredItems}
                searchTerm={searchTerm}
                onClearFilters={() => { setSearchTerm(''); setFilterType([]); }}
                rowKey="id"
                paginated
                itemsPerPage={10}
            />

            {selectedItem && (
                <Modal
                    isOpen={!!selectedItem}
                    onClose={() => setSelectedItem(null)}
                    title={`Silinen Risk Kaydı Detayı - ${selectedItem.id}`}
                    size="lg"
                    footer={
                        <ModalFooter onCancel={() => setSelectedItem(null)} cancelText="Kapat">
                            {isManager && (
                                <Button variant="primary" leftIcon={<RotateCcw size={14} />} onClick={() => { setConfirmRestore({ isOpen: true, item: selectedItem }); setSelectedItem(null); }}>
                                    Geri Yükle
                                </Button>
                            )}
                        </ModalFooter>
                    }
                >
                    <div className="space-y-4 text-xs">
                        <div className="bg-rose-50/60 p-4 rounded-xl border border-rose-200/80 space-y-2">
                            <h4 className="font-bold text-sm text-slate-900">{selectedItem.title}</h4>
                            <p className="text-slate-500 font-medium mt-0.5">
                                <StatusBadge value={TYPE_LABELS[selectedItem.type]} type="status" />
                            </p>
                        </div>
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Silen Kullanıcı', value: selectedItem.deletedBy },
                                { label: 'Silme Nedeni', value: selectedItem.reason },
                                { label: 'Orijinal Durum', value: <StatusBadge value={selectedItem.originalStatus} type="status" /> },
                                { label: 'Silinme Tarihi', value: <DateDisplay value={selectedItem.deletedAt} className="font-bold text-slate-900" /> },
                            ]}
                        />
                    </div>
                </Modal>
            )}

            <ConfirmModal
                isOpen={confirmRestore.isOpen}
                onClose={() => setConfirmRestore({ isOpen: false, item: null })}
                title="Kaydı Geri Yükle"
                message={`"${confirmRestore.item?.title}" kaydını geri yüklemek istediğinize emin misiniz?`}
                confirmText="Geri Yükle"
                type="success"
                onConfirm={() => confirmRestore.item && handleRestore(confirmRestore.item)}
            />

            <ConfirmModal
                isOpen={confirmPermanentDelete.isOpen}
                onClose={() => setConfirmPermanentDelete({ isOpen: false, item: null })}
                title="Kalıcı Silme"
                message={`"${confirmPermanentDelete.item?.title}" kaydını kalıcı olarak silmek istediğinize emin misiniz?`}
                confirmText="Kalıcı Sil"
                variant="danger"
                onConfirm={() => confirmPermanentDelete.item && handlePermanentDelete(confirmPermanentDelete.item)}
            />

            <ConfirmModal
                isOpen={showEmptyConfirm}
                onClose={() => setShowEmptyConfirm(false)}
                title="Geri Dönüşüm Kutusunu Boşalt"
                message={`Geri dönüşüm kutusundaki ${trashItems.length} kaydın tamamını kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`}
                confirmText="Tümünü Kalıcı Sil"
                cancelText="Vazgeç"
                variant="danger"
                onConfirm={handleEmptyTrash}
            />
        </div>
    );
}

export default function RiskTrashPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_UZMANI', 'RISK_YONETICISI', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <RiskTrashPageContent />
        </RequireRole>
    );
}
