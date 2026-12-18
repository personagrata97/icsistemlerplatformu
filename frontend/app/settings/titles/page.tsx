'use client';
import RequireRole from '@/components/auth/RequireRole';
import PageHeader from '@/components/ui/PageHeader';
import { useState, useEffect } from 'react';
import { Briefcase, Plus, Edit2, Trash2, Shield, ArrowUp, ArrowDown, CheckCircle, XCircle } from 'lucide-react';
import { useToast } from '@/components/Toast';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import Checkbox from '@/components/ui/Checkbox';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import ConfirmModal from '@/components/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Tooltip from '@/components/ui/Tooltip';
import { organizationApi } from '@/lib/organization-api';
import { getUserErrorMessage } from '@/lib/error-utils';

interface JobTitleItem {
    id: string;
    name: string;
    module: string;
    cadre: number;
    unitId?: string;
    isActive: boolean;
    unit?: { id: string; name: string };
}

const MODULE_OPTIONS = [
    { value: 'audit', label: 'Teftiş Kurulu Müdürlüğü' },
    { value: 'control', label: 'İç Kontrol ve Uyum Müdürlüğü' },
    { value: 'risk', label: 'Risk Yönetimi Müdürlüğü' },
    { value: 'sanction', label: 'Uyum Birimi' },
    { value: 'genel', label: 'Genel Kurumsal Kadrolar' }
];

function JobTitlesPageContent() {
    const { showToast } = useToast();
    const [titles, setTitles] = useState<JobTitleItem[]>([]);
    const [units, setUnits] = useState<{ id: string; name: string }[]>([]);
    const [selectedModule, setSelectedModule] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        module: 'audit',
        cadre: '1',
        unitId: '',
        isActive: true
    });

    useEffect(() => {
        loadData();
    }, [selectedModule]);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [titlesData, unitsData] = await Promise.all([
                organizationApi.getTitles(selectedModule === 'all' ? undefined : selectedModule),
                organizationApi.getUnits()
            ]);
            setTitles(titlesData || []);
            setUnits(unitsData || []);
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Kadro ve ünvan verileri yüklenemedi.'), 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleOpenCreate = () => {
        setModalMode('create');
        setEditingId(null);
        const currentTitles = selectedModule === 'all' ? titles : titles.filter(t => t.module === selectedModule);
        const nextCadre = currentTitles.length + 1;
        setFormData({
            name: '',
            module: selectedModule === 'all' ? 'audit' : selectedModule,
            cadre: String(nextCadre),
            unitId: '',
            isActive: true
        });
        setIsModalOpen(true);
    };

    const handleOpenEdit = (title: JobTitleItem) => {
        setModalMode('edit');
        setEditingId(title.id);
        setFormData({
            name: title.name,
            module: title.module,
            cadre: String(title.cadre),
            unitId: title.unitId || '',
            isActive: title.isActive
        });
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.name.trim()) {
            showToast('Ünvan adı boş bırakılamaz.', 'error');
            return;
        }

        try {
            const payload = {
                name: formData.name.trim(),
                module: formData.module,
                cadre: parseInt(formData.cadre) || 1,
                unitId: formData.unitId || undefined,
                isActive: formData.isActive
            };

            if (modalMode === 'create') {
                await organizationApi.createTitle(payload);
                showToast('Yeni ünvan kadrosu oluşturuldu.', 'success');
            } else if (editingId) {
                await organizationApi.updateTitle(editingId, payload);
                showToast('Ünvan kadrosu güncellendi.', 'success');
            }

            setIsModalOpen(false);
            loadData();
        } catch (error: any) {
            showToast(error.message || 'İşlem başarısız.', 'error');
        }
    };

    const handleToggleActive = async (title: JobTitleItem) => {
        try {
            await organizationApi.updateTitle(title.id, { isActive: !title.isActive });
            showToast(`Ünvan durumu ${!title.isActive ? 'Aktif' : 'Pasif'} yapıldı.`, 'info');
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Durum güncellenemedi.'), 'error');
        }
    };

    const confirmDelete = async () => {
        if (!deleteConfirm) return;
        try {
            await organizationApi.deleteTitle(deleteConfirm);
            showToast('Ünvan pasifleştirildi/silindi.', 'success');
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'İşlem başarısız.'), 'error');
        } finally {
            setDeleteConfirm(null);
        }
    };

    const filteredTitles = titles.filter((t) => {
        if (selectedModule !== 'all' && t.module !== selectedModule) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            t.name.toLocaleLowerCase('tr-TR').includes(q) ||
            (t.unit?.name && t.unit.name.toLocaleLowerCase('tr-TR').includes(q));
        const statusLabel = t.isActive ? 'Aktif' : 'Pasif';
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(statusLabel);
        return matchesSearch && matchesStatus;
    });

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 p-6 md:p-10">
            <PageHeader
                title="Kadro ve Ünvan Yönetimi"
                subtitle="Modül bazlı kurumsal kademe listesi, ünvan hiyerarşisi ve birim eşleştirmeleri"
            />

            {/* Action Bar & Module Filter */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <SegmentedTabs
                    tabs={[
                        { id: 'all', label: 'Tüm Modüller' },
                        ...MODULE_OPTIONS.map((mod) => ({ id: mod.value, label: mod.label })),
                    ]}
                    activeTab={selectedModule}
                    onChange={(id) => setSelectedModule(id)}
                />

                <Button onClick={handleOpenCreate} leftIcon={<Plus size={16} />} className="whitespace-nowrap shrink-0">
                    Yeni Ünvan / Kadro Ekle
                </Button>
            </div>

            <PageToolbar
                searchPlaceholder="Ünvan veya ilgili birim ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                filters={
                    <DataFilterPanel
                        data={titles}
                        onClear={() => { setStatusFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'status', label: 'Kadro Durumu', accessor: (t) => (t.isActive ? 'Aktif' : 'Pasif'), value: statusFilter, onChange: setStatusFilter },
                        ]}
                    />
                }
            />

            {/* Content Table - Centralized DataTable */}
            <DataTable
                rowKey="id"
                data={filteredTitles}
                loading={isLoading}
                searchTerm={searchTerm}
                hasActiveFilters={statusFilter.length > 0 || selectedModule !== 'all'}
                onClearFilters={() => { setStatusFilter([]); setSelectedModule('all'); setSearchTerm(''); }}
                emptyIcon={Briefcase}
                emptyTitle="Tanımlı Ünvan Bulunamadı"
                emptyDescription="Bu filtreye uygun aktif veya pasif bir kadro ünvanı bulunmamaktadır."
                columns={[
                    {
                        key: 'cadre',
                        header: 'Kademe',
                        sortable: true,
                        width: '130px',
                        render: (title: JobTitleItem) => (
                            <span className="tabular-nums font-bold text-emerald-700">Seviye #{title.cadre}</span>
                        )
                    },
                    {
                        key: 'name',
                        header: 'Ünvan Adı',
                        sortable: true,
                        render: (title: JobTitleItem) => (
                            <span className="font-bold text-slate-900">{title.name}</span>
                        )
                    },
                    {
                        key: 'module',
                        header: 'Modül',
                        sortable: true,
                        render: (title: JobTitleItem) => {
                            const modObj = MODULE_OPTIONS.find(m => m.value === title.module);
                            return (
                                <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg font-medium text-slate-700 text-xs">
                                    {modObj ? modObj.label : title.module}
                                </span>
                            );
                        }
                    },
                    {
                        key: 'unit',
                        header: 'İlgili Birim',
                        render: (title: JobTitleItem) => (
                            <span className="text-slate-600">{title.unit?.name || '—'}</span>
                        )
                    },
                    {
                        key: 'isActive',
                        header: 'Durum',
                        sortable: true,
                        render: (title: JobTitleItem) => (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleToggleActive(title)}
                                className="!p-0 !h-auto hover:!bg-transparent"
                            >
                                <Badge variant={title.isActive ? 'success' : 'danger'} size="md" className="gap-1.5 cursor-pointer">
                                    {title.isActive ? <CheckCircle size={12} /> : <XCircle size={12} />}
                                    {title.isActive ? 'Aktif Kadro' : 'Pasif Kadro'}
                                </Badge>
                            </Button>
                        )
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        align: 'right' as const,
                        width: '100px',
                        render: (title: JobTitleItem) => (
                            <TableActions
                                items={[
                                    { label: 'Düzenle', icon: Edit2, onClick: () => handleOpenEdit(title) },
                                    { label: 'Pasifleştir', icon: Trash2, variant: 'danger', onClick: () => setDeleteConfirm(title.id) }
                                ]}
                            />
                        )
                    }
                ]}
                paginated
                itemsPerPage={10}
            />

            {/* Modal for Add / Edit */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={modalMode === 'create' ? 'Yeni Kadro Ünvanı Ekle' : 'Kadro Ünvanı Düzenle'}
                footer={
                    <ModalFooter
                        onCancel={() => setIsModalOpen(false)}
                        submitText="Kaydet"
                        submitType="submit"
                        submitForm="job-title-form"
                    />
                }
            >
                <form id="job-title-form" onSubmit={handleSave} className="space-y-4 pt-2">
                    <FormInput
                        label="Ünvan Adı *"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="Örn: Kıdemli Başmüfettiş"
                        required
                    />

                    <CustomSelect
                        label="Modül *"
                        value={formData.module}
                        onChange={(val) => setFormData({ ...formData, module: val as string })}
                        options={MODULE_OPTIONS}
                    />

                    <FormInput
                        label="Kademe Sıra Numarası *"
                        type="number"
                        min="1"
                        value={formData.cadre}
                        onChange={(e) => setFormData({ ...formData, cadre: e.target.value })}
                        placeholder="Örn: 1 (En alt kıdem) - 5 (Yönetici kademesi)"
                    />

                    <CustomSelect
                        label="Bağlı Olduğu Resmî Birim (Opsiyonel)"
                        value={formData.unitId}
                        onChange={(val) => setFormData({ ...formData, unitId: val as string })}
                        options={[
                            { value: '', label: 'Genel / Tüm Birimler' },
                            ...units.map(u => ({ value: u.id, label: u.name }))
                        ]}
                    />

                    <div className="pt-2">
                        <Checkbox
                            id="isActive"
                            checked={formData.isActive}
                            onChange={(checked) => setFormData({ ...formData, isActive: checked })}
                            label="Kadro Aktif Kullanımda"
                        />
                    </div>
                </form>
            </Modal>

            {/* Confirm Modal */}
            {deleteConfirm && (
                <ConfirmModal
                    isOpen={!!deleteConfirm}
                    onClose={() => setDeleteConfirm(null)}
                    onConfirm={confirmDelete}
                    title="Ünvanı Pasifleştir"
                    message="Bu kadro ünvanı pasif konuma getirilecek. Devam etmek istiyor musunuz?"
                />
            )}
        </div>
    );
}

export default function JobTitlesPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <JobTitlesPageContent />
        </RequireRole>
    );
}
