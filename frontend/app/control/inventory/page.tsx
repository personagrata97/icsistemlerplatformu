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
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import LoadingState from '@/components/ui/LoadingState';
import Pagination from '@/components/ui/Pagination';
import { Layers, CheckCircle2, Sliders, Activity, Plus, RefreshCw, BookOpen } from 'lucide-react';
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
    const [cosoMetaMap, setCosoMetaMap] = useState<Record<string, any>>({});
    const [cosoPrinciples, setCosoPrinciples] = useState<any[]>([]);
    const [seedingLibrary, setSeedingLibrary] = useState(false);
    const [cosoModalTarget, setCosoModalTarget] = useState<any>(null);
    const [cosoForm, setCosoForm] = useState({
        cosoComponent: 'Kontrol Faaliyetleri',
        cosoPrinciple: '10',
        kciName: '',
        kciActual: '0',
        kciThreshold: '0',
        kciUnit: 'Adet',
        inherentLikelihood: '4',
        inherentImpact: '4',
        residualLikelihood: '2',
        residualImpact: '2',
    });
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
            const [res, cosoRes] = await Promise.all([
                controlApi.getInventory({ status: statusFilter, search: searchTerm, page: 1, pageSize: 500 }),
                controlApi.getCosoRcsaMatrix().catch(() => null),
            ]);
            setControlsList(res.items || res.data || []);
            setTotal(res.total || 0);
            if (cosoRes?.controlsMeta) setCosoMetaMap(cosoRes.controlsMeta);
            if (Array.isArray(cosoRes?.cosoPrinciples)) setCosoPrinciples(cosoRes.cosoPrinciples);
        } catch (error) {
            console.error('Kontrol envanteri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kontrol envanteri yüklenirken hata oluştu'), 'error');
            setControlsList([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    const handleSeedTfsLibrary = async () => {
        setSeedingLibrary(true);
        try {
            const res = await controlApi.seedTfsLibrary();
            showToast(`6361 SK TFŞ Kütüphanesi uygulandı: ${res?.created ?? 0} yeni kontrol eklendi, ${res?.skipped ?? 0} mevcut kontrol korundu.`, 'success');
            await loadControls();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'TFŞ kontrol kütüphanesi yüklenemedi.'), 'error');
        } finally {
            setSeedingLibrary(false);
        }
    };

    const openCosoModal = (item: any) => {
        const meta = cosoMetaMap[item.id] || {};
        setCosoModalTarget(item);
        setCosoForm({
            cosoComponent: meta.cosoComponent || 'Kontrol Faaliyetleri',
            cosoPrinciple: String(meta.cosoPrinciple || 10),
            kciName: meta.kciName || 'Test Sapma Sayısı',
            kciActual: String(meta.kciActual ?? 0),
            kciThreshold: String(meta.kciThreshold ?? 0),
            kciUnit: meta.kciUnit || 'Adet',
            inherentLikelihood: String(meta.inherentLikelihood ?? 4),
            inherentImpact: String(meta.inherentImpact ?? 4),
            residualLikelihood: String(meta.residualLikelihood ?? 2),
            residualImpact: String(meta.residualImpact ?? 2),
        });
    };

    const handleSaveCosoKci = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!cosoModalTarget) return;
        setSubmitting(true);
        try {
            await controlApi.updateControlCosoKci(cosoModalTarget.id, {
                cosoComponent: cosoForm.cosoComponent,
                cosoPrinciple: Number(cosoForm.cosoPrinciple),
                kciName: cosoForm.kciName,
                kciActual: Number(cosoForm.kciActual),
                kciThreshold: Number(cosoForm.kciThreshold),
                kciUnit: cosoForm.kciUnit,
                inherentLikelihood: Number(cosoForm.inherentLikelihood),
                inherentImpact: Number(cosoForm.inherentImpact),
                residualLikelihood: Number(cosoForm.residualLikelihood),
                residualImpact: Number(cosoForm.residualImpact),
            });
            showToast(`${cosoModalTarget.kod} için COSO 2013 & KCI profili güncellendi.`, 'success');
            setCosoModalTarget(null);
            await loadControls();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'COSO / KCI bilgisi kaydedilemedi.'), 'error');
        } finally {
            setSubmitting(false);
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
            <PageHeader title="Süreç ve Kontrol Envanteri" subtitle="Tüm kurumsal süreçlerin, kontrol noktalarının ve risk kütüphanesinin yönetimi" />
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kontrol Envanteri"
                    value={controlsList.length}
                    icon={Layers}
                    color="blue"
                    infoTooltip="Sistemde kayıtlı toplam kontrol tanımı"
                    active={statusFilter === 'ALL' && typeFilter.length === 0}
                    onClick={() => { setStatusFilter('ALL'); setTypeFilter([]); }}
                />
                <StatCard
                    title="Aktif Kontroller"
                    value={effectiveControls}
                    icon={CheckCircle2}
                    color="emerald"
                    infoTooltip="Sistemde aktif olarak çalışan kontroller"
                    active={statusFilter === 'Aktif'}
                    onClick={() => setStatusFilter(statusFilter === 'Aktif' ? 'ALL' : 'Aktif')}
                />
                <StatCard
                    title="Gelişime Açık Kontroller"
                    value={controlsList.length - effectiveControls}
                    icon={Activity}
                    color="amber"
                    infoTooltip="Testlerde aksama tespit edilmiş kontroller"
                    active={statusFilter === 'Pasif'}
                    onClick={() => setStatusFilter(statusFilter === 'Pasif' ? 'ALL' : 'Pasif')}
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
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" isLoading={seedingLibrary} leftIcon={<BookOpen size={16} />} onClick={handleSeedTfsLibrary}>
                            6361 SK TFŞ Kontrol Kütüphanesi Yükle
                        </Button>
                        <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => setIsAddModalOpen(true)}>
                            Yeni Kontrol Tanımla
                        </Button>
                    </div>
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
                            key: 'coso',
                            header: 'COSO & KCI',
                            width: '210px',
                            render: (item: any) => {
                                const meta = cosoMetaMap[item.id];
                                if (!meta) return <span className="text-xs text-slate-400">Standart</span>;
                                return (
                                    <div className="space-y-1">
                                        <Badge variant="info" size="sm">{meta.cosoComponent}</Badge>
                                        <div className="text-[11px] text-slate-600 tabular-nums">
                                            <span className={meta.isKciBreached ? 'text-red-700 font-bold' : ''}>
                                                KCI: {meta.kciActual} / {meta.kciThreshold} {meta.kciUnit}
                                            </span>
                                        </div>
                                    </div>
                                );
                            }
                        },
                        {
                            key: 'durum',
                            header: 'Durum',
                            width: '120px',
                            render: (item: any) => <StatusBadge value={item.durum} type="status" />
                        },
                        {
                            key: 'cosoAction',
                            header: 'COSO / KCI',
                            width: '120px',
                            align: 'center',
                            render: (item: any) => (
                                <Button size="sm" variant="secondary" onClick={() => openCosoModal(item)}>
                                    COSO / KCI
                                </Button>
                            )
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
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitText="Veritabanına Kaydet"
                        submitType="submit"
                        submitForm="control-inventory-add-form"
                        loading={submitting}
                    />
                }
            >
                <form id="control-inventory-add-form" onSubmit={handleAddControl} className="space-y-4 text-xs">
                    <FormInput
                        label="Kontrol Adı / Tanımı"
                        required
                        placeholder="Örn: Tasarruf Finansman Tahsisat Yetki Limitlerinin Sistemsel Kısıtlanması Kontrolü"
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
                </form>
            </Modal>

            <Modal
                isOpen={!!cosoModalTarget}
                onClose={() => setCosoModalTarget(null)}
                title={`COSO 2013 & KCI / RCSA Profili — ${cosoModalTarget?.kod || ''}`}
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setCosoModalTarget(null)}
                        submitText="COSO / KCI Kaydet"
                        submitType="submit"
                        submitForm="control-coso-kci-form"
                        loading={submitting}
                    />
                }
            >
                <form id="control-coso-kci-form" onSubmit={handleSaveCosoKci} className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                        <CustomSelect
                            label="COSO Bileşeni"
                            value={cosoForm.cosoComponent}
                            onChange={(val) => setCosoForm({ ...cosoForm, cosoComponent: val as string })}
                            options={[
                                { value: 'Kontrol Ortamı', label: 'Kontrol Ortamı' },
                                { value: 'Risk Değerlendirmesi', label: 'Risk Değerlendirmesi' },
                                { value: 'Kontrol Faaliyetleri', label: 'Kontrol Faaliyetleri' },
                                { value: 'Bilgi ve İletişim', label: 'Bilgi ve İletişim' },
                                { value: 'İzleme Faaliyetleri', label: 'İzleme Faaliyetleri' },
                            ]}
                        />
                        <CustomSelect
                            label="COSO İlkesi (1–17)"
                            value={cosoForm.cosoPrinciple}
                            onChange={(val) => setCosoForm({ ...cosoForm, cosoPrinciple: val as string })}
                            options={
                                cosoPrinciples.length > 0
                                    ? cosoPrinciples.map((p: any) => ({ value: String(p.id), label: p.title }))
                                    : Array.from({ length: 17 }, (_, i) => ({ value: String(i + 1), label: `COSO İlke ${i + 1}` }))
                            }
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-start">
                        <div className="md:col-span-2">
                            <FormInput
                                label="Anahtar Kontrol Göstergesi (KCI)"
                                value={cosoForm.kciName}
                                onChange={(e) => setCosoForm({ ...cosoForm, kciName: e.target.value })}
                            />
                        </div>
                        <FormInput
                            label="Gerçekleşen KCI"
                            type="number"
                            step="0.01"
                            value={cosoForm.kciActual}
                            onChange={(e) => setCosoForm({ ...cosoForm, kciActual: e.target.value })}
                        />
                        <FormInput
                            label="KCI Eşiği"
                            type="number"
                            step="0.01"
                            value={cosoForm.kciThreshold}
                            onChange={(e) => setCosoForm({ ...cosoForm, kciThreshold: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <FormInput
                            label="Doğal Olasılık (1–5)"
                            type="number"
                            min="1"
                            max="5"
                            value={cosoForm.inherentLikelihood}
                            onChange={(e) => setCosoForm({ ...cosoForm, inherentLikelihood: e.target.value })}
                        />
                        <FormInput
                            label="Doğal Etki (1–5)"
                            type="number"
                            min="1"
                            max="5"
                            value={cosoForm.inherentImpact}
                            onChange={(e) => setCosoForm({ ...cosoForm, inherentImpact: e.target.value })}
                        />
                        <FormInput
                            label="Artık Olasılık (1–5)"
                            type="number"
                            min="1"
                            max="5"
                            value={cosoForm.residualLikelihood}
                            onChange={(e) => setCosoForm({ ...cosoForm, residualLikelihood: e.target.value })}
                        />
                        <FormInput
                            label="Artık Etki (1–5)"
                            type="number"
                            min="1"
                            max="5"
                            value={cosoForm.residualImpact}
                            onChange={(e) => setCosoForm({ ...cosoForm, residualImpact: e.target.value })}
                        />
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
