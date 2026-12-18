'use client';
import RefreshButton from '@/components/ui/RefreshButton';

import React, { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import FormTextarea from '@/components/ui/FormTextarea';
import FormInput from '@/components/ui/FormInput';
import CustomSelect from '@/components/ui/CustomSelect';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import Pagination from '@/components/ui/Pagination';
import DataTable, { Column } from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import TableActions from '@/components/ui/TableActions';
import ConfirmModal from '@/components/ConfirmModal';
import PersonCell from '@/components/ui/PersonCell';
import { DateDisplay } from '@/components/ui/DateDisplay';
import RequireRole from '@/components/auth/RequireRole';
import { MODULE_TERMS } from '@/lib/terminology';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { controlApi } from '@/lib/control-api';
import {
    Scale, CheckCircle2, AlertTriangle, ShieldCheck, RefreshCw, Send,
    Upload, FileText, Clock
} from 'lucide-react';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function ControlConciliationPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'BIRIM_KULLANICISI']}>
            <ControlConciliationPageContent />
        </RequireRole>
    );
}

function ControlConciliationPageContent() {
    const { showToast } = useToast();
    const { user, hasRole } = useAuth();
    const isControlStaff =
        hasRole('CONTROL_ADMIN') ||
        hasRole('CONTROL_MANAGER') ||
        hasRole('CONTROL_OFFICER') ||
        hasRole('COMPLIANCE_ADMIN') ||
        hasRole('KONTROL_YONETICISI') ||
        hasRole('KONTROL_UZMANI') ||
        hasRole('ADMIN') ||
        hasRole('SUPER_ADMIN');

    // State
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
    const [onlyPendingResponse, setOnlyPendingResponse] = useState(false);
    const [selectedSeverity, setSelectedSeverity] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [deficienciesList, setDeficienciesList] = useState<any[]>([]);
    const [selectedDeficiency, setSelectedDeficiency] = useState<any>(null);

    // Modals
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [showDecisionModal, setShowDecisionModal] = useState(false);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [showApprovalModal, setShowApprovalModal] = useState(false);
    const [selectedEvidence, setSelectedEvidence] = useState<any>(null);

    // Form inputs
    const [unitResponseText, setUnitResponseText] = useState('');
    const [decisionType, setDecisionType] = useState<'UZLASILDI' | 'UST_YONETIM'>('UZLASILDI');
    const [decisionReason, setDecisionReason] = useState('');
    const [evidenceFileName, setEvidenceFileName] = useState('');
    const [evidenceDesc, setEvidenceDesc] = useState('');
    const [evidenceFilePath, setEvidenceFilePath] = useState('');
    const [approvalStatus, setApprovalStatus] = useState<'ONAYLANDI' | 'REDDEDILDI'>('ONAYLANDI');
    const [rejectionReason, setRejectionReason] = useState('');

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);

    const loadDeficiencies = async () => {
        setLoading(true);
        try {
            const data = await controlApi.getDeficiencies({ page: 1, pageSize: 500 });
            setDeficienciesList(Array.isArray(data) ? data : (data?.items || []));
        } catch (error) {
            console.error('Mutabakat verileri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Mutabakat verileri yüklenirken hata oluştu'), 'error');
            setDeficienciesList([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDeficiencies();
    }, []);

    // Workflows
    const handleSendToConciliation = async (id: string) => {
        setSubmitting(true);
        try {
            await controlApi.sendToConciliation(id);
            showToast(`${MODULE_TERMS.control.tespitAdi} mutabakat için sorumlu birime gönderildi.`, 'success');
            setShowDetailModal(false);
            await loadDeficiencies();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitResponse = async (response: 'KATILIYOR' | 'KISMEN_KATILIYOR' | 'KATILMIYOR') => {
        if (!selectedDeficiency) return;
        if ((response === 'KISMEN_KATILIYOR' || response === 'KATILMIYOR') && !unitResponseText.trim()) {
            showToast('Lütfen yanıt gerekçenizi giriniz.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await controlApi.submitUnitResponse(selectedDeficiency.id, response, unitResponseText);
            showToast('Birim mutabakat yanıtı kaydedildi.', 'success');
            setShowDetailModal(false);
            setUnitResponseText('');
            await loadDeficiencies();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDecideConciliation = async () => {
        if (!selectedDeficiency) return;
        if (decisionType === 'UST_YONETIM' && !decisionReason.trim()) {
            showToast('Uyuşmazlık kararı için gerekçe yazılması zorunludur.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await controlApi.decideConciliation(selectedDeficiency.id, decisionType, decisionReason);
            showToast(`Mutabakat kararı kaydedildi (${decisionType === 'UZLASILDI' ? 'Uzlaşıldı' : 'Üst Yönetime Sevk'}).`, 'success');
            setShowDecisionModal(false);
            setShowDetailModal(false);
            setDecisionReason('');
            await loadDeficiencies();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Karar kaydedilemedi'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleOfficiallyNotify = async (id: string) => {
        setSubmitting(true);
        try {
            await controlApi.officiallyNotify(id);
            showToast(`${MODULE_TERMS.control.tespitAdi} resmen tebliğ edildi. Aksiyon takibi başladı.`, 'success');
            setShowDetailModal(false);
            await loadDeficiencies();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Tebliğ işlemi başarısız'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleUploadEvidence = async () => {
        if (!selectedDeficiency || !evidenceFileName.trim() || !evidenceDesc.trim()) {
            showToast('Lütfen dosya adı ve açıklama alanlarını doldurunuz.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await controlApi.uploadEvidence(selectedDeficiency.id, evidenceFileName.trim(), evidenceDesc.trim(), evidenceFilePath);
            showToast('Aksiyon/Test kanıtı başarıyla yüklendi.', 'success');
            setShowUploadModal(false);
            setEvidenceFileName('');
            setEvidenceDesc('');
            setEvidenceFilePath('');
            await loadDeficiencies();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Kanıt yüklenemedi'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleApproveEvidence = async () => {
        if (!selectedEvidence) return;
        if (selectedEvidence.uploadedById === user?.id) {
            showToast('Kanıtı yükleyen kişi kendi kanıtını onaylayamaz.', 'error');
            return;
        }
        if (approvalStatus === 'REDDEDILDI' && !rejectionReason.trim()) {
            showToast('Red Kararı için gerekçe yazılması zorunludur.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await controlApi.approveEvidence(selectedEvidence.id, approvalStatus, rejectionReason);
            showToast(`Kanıt kararı başarıyla kaydedildi (${approvalStatus === 'ONAYLANDI' ? 'Onaylandı & Eksiklik Kapatıldı' : 'Reddedildi'}).`, 'success');
            setShowApprovalModal(false);
            setShowDetailModal(false);
            setSelectedEvidence(null);
            setRejectionReason('');
            await loadDeficiencies();
        } catch (error: any) {
            showToast(error.message || 'Kanıt değerlendirme başarısız oldu.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    // Filters & Pagination
    const clearFilters = () => {
        setSearchTerm('');
        setSelectedStatus([]);
        setOnlyPendingResponse(false);
        setSelectedSeverity([]);
    };

    const filtered = deficienciesList.filter((d: any) => {
        const title = d.title || '';
        const code = d.code || d.id || '';
        const unit = d.responsibleUnit || d.control?.department || '';
        const q = searchTerm.toLowerCase();

        const matchesSearch = title.toLowerCase().includes(q) || code.toLowerCase().includes(q) || unit.toLowerCase().includes(q);
        const matchesStatus = selectedStatus.length === 0 || selectedStatus.includes(d.status);
        const matchesPending = !onlyPendingResponse || (d.unitResponse === 'BEKLEMEDE' && d.status === 'Mutabakata Gönderildi');
        const matchesSeverity = selectedSeverity.length === 0 || selectedSeverity.includes(d.severity);

        return matchesSearch && matchesStatus && matchesPending && matchesSeverity;
    });

    const isFiltered = searchTerm !== '' || selectedStatus.length > 0 || onlyPendingResponse || selectedSeverity.length > 0;
    const paginatedItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const getStageStep = (d: any) => {
        if (d.status === 'Kapalı') return 5;
        if (d.status === 'Aksiyonda') return 4;
        if (d.status === 'Tebliğ Edildi') return 3;
        if (d.conciliationStatus === 'UZLASILDI' || d.conciliationStatus === 'UST_YONETIM') return 2;
        if (d.status === 'Mutabakata Gönderildi' || d.unitResponse) return 1;
        return 0;
    };

    const columns: Column<any>[] = [
        {
            key: 'code',
            header: `${MODULE_TERMS.control.tespitAdi} Kodu & Tanım`,
            render: (row: any) => (
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <CodeBadge code={row.code || row.id} />
                        <span className="font-semibold text-sm text-slate-800 hover:text-teal-700 cursor-pointer" onClick={() => { setSelectedDeficiency(row); setShowDetailModal(true); }}>
                            {row.title}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1">{row.description}</p>
                </div>
            )
        },
        {
            key: 'responsibleUnit',
            header: 'Sorumlu Birim',
            sortable: true,
            render: (row: any) => (
                <span className="text-xs font-medium text-slate-700">{row.responsibleUnit || row.control?.department || '-'}</span>
            )
        },
        {
            key: 'severity',
            header: 'Önem Düzeyi',
            sortable: true,
            render: (row: any) => <StatusBadge type="risk" value={row.severity} />
        },
        {
            key: 'status',
            header: 'İş Akış Durumu',
            sortable: true,
            render: (row: any) => <StatusBadge type="status" value={row.status} />
        },
        {
            key: 'unitResponse',
            header: 'Birim Yanıtı',
            sortable: true,
            render: (row: any) => <StatusBadge type="status" value={row.unitResponse || 'BEKLEMEDE'} />
        },
        {
            key: 'actions',
            header: 'İşlemler',
            sortable: true,
            render: (row: any) => (
                <TableActions
                    items={[
                        {
                            label: 'Detay & Süreç Takibi',
                            icon: <FileText size={14} />,
                            onClick: () => { setSelectedDeficiency(row); setShowDetailModal(true); }
                        },
                        {
                            label: 'Kanıt Yükle',
                            icon: <Upload size={14} />,
                            onClick: () => { setSelectedDeficiency(row); setShowUploadModal(true); }
                        }
                    ]}
                />
            )
        }
    ];

    return (
        <div className="space-y-6 pb-12">
            <PageHeader
                title="İç Kontrol Mutabakat & Tebliğ Yönetimi"
                subtitle="Testler sonucu oluşan kontrol eksikliklerinin birimlerle mutabakat, resmi tebliğ, aksiyon takibi ve kanıt doğrulama süreçleri."
                actions={
                    <RefreshButton onClick={loadDeficiencies} />
                }
            />

            {/* Scorecard Summary */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Mutabakata Gönderilen"
                    value={deficienciesList.filter(d => d.status === 'Mutabakata Gönderildi').length}
                    icon={Send}
                    color="blue"
                    active={!onlyPendingResponse && selectedStatus.length === 1 && selectedStatus[0] === 'Mutabakata Gönderildi'}
                    onClick={() => {
                        if (!onlyPendingResponse && selectedStatus.length === 1 && selectedStatus[0] === 'Mutabakata Gönderildi') {
                            setSelectedStatus([]);
                        } else {
                            setOnlyPendingResponse(false);
                            setSelectedStatus(['Mutabakata Gönderildi']);
                        }
                    }}
                />
                <StatCard
                    title="Birim Yanıtı Bekleyen"
                    value={deficienciesList.filter(d => d.unitResponse === 'BEKLEMEDE' && d.status === 'Mutabakata Gönderildi').length}
                    icon={Clock}
                    color="amber"
                    active={onlyPendingResponse}
                    onClick={() => {
                        if (onlyPendingResponse) {
                            setOnlyPendingResponse(false);
                            setSelectedStatus([]);
                        } else {
                            setOnlyPendingResponse(true);
                            setSelectedStatus(['Mutabakata Gönderildi']);
                        }
                    }}
                />
                <StatCard
                    title="Tebliğ Edilen & Aksiyonda"
                    value={deficienciesList.filter(d => d.status === 'Tebliğ Edildi' || d.status === 'Aksiyonda').length}
                    icon={ShieldCheck}
                    color="indigo"
                    active={!onlyPendingResponse && selectedStatus.length === 2 && selectedStatus.includes('Tebliğ Edildi') && selectedStatus.includes('Aksiyonda')}
                    onClick={() => {
                        setOnlyPendingResponse(false);
                        setSelectedStatus(
                            selectedStatus.length === 2 && selectedStatus.includes('Tebliğ Edildi') && selectedStatus.includes('Aksiyonda')
                                ? []
                                : ['Tebliğ Edildi', 'Aksiyonda']
                        );
                    }}
                />
                <StatCard
                    title="Kapanan Eksiklikler"
                    value={deficienciesList.filter(d => d.status === 'Kapalı').length}
                    icon={CheckCircle2}
                    color="emerald"
                    active={!onlyPendingResponse && selectedStatus.length === 1 && selectedStatus[0] === 'Kapalı'}
                    onClick={() => {
                        setOnlyPendingResponse(false);
                        setSelectedStatus(selectedStatus.length === 1 && selectedStatus[0] === 'Kapalı' ? [] : ['Kapalı']);
                    }}
                />
            </div>

            {/* Filter Toolbar */}
            <PageToolbar
                searchPlaceholder="Eksiklik kodu, tanım veya birim arayın..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadDeficiencies}
                filters={
                    <DataFilterPanel
                        data={deficienciesList}
                        label="Filtrele"
                        onClear={clearFilters}
                        fields={[
                            {
                                id: 'status',
                                label: 'İş Akış Durumu',
                                accessor: 'status',
                                value: selectedStatus,
                                onChange: setSelectedStatus,
                                baseOptions: [
                                    { value: 'Taslak', label: 'Taslak' },
                                    { value: 'Açık', label: 'Açık' },
                                    { value: 'Mutabakata Gönderildi', label: 'Mutabakata Gönderildi' },
                                    { value: 'Uzlaşıldı', label: 'Uzlaşıldı' },
                                    { value: 'Uyuşmazlık', label: 'Uyuşmazlık' },
                                    { value: 'Üst Yönetim Değerlendirmesinde', label: 'Üst Yönetim Değerlendirmesinde' },
                                    { value: 'Tebliğ Edildi', label: 'Tebliğ Edildi' },
                                    { value: 'Aksiyonda', label: 'Aksiyonda' },
                                    { value: 'Kapalı', label: 'Kapalı' },
                                ],
                            },
                            {
                                id: 'severity',
                                label: 'Önem Düzeyi',
                                accessor: 'severity',
                                value: selectedSeverity,
                                onChange: setSelectedSeverity,
                                baseOptions: [
                                    { value: 'Düşük', label: 'Düşük' },
                                    { value: 'Orta', label: 'Orta' },
                                    { value: 'Yüksek', label: 'Yüksek' },
                                    { value: 'Kritik', label: 'Kritik' },
                                ],
                            },
                        ]}
                    />
                }
            />

            {/* Table */}
            <div className="space-y-4">
                <DataTable
                    data={paginatedItems}
                    columns={columns}
                    loading={loading}
                    rowKey="id"
                    searchTerm={searchTerm}
                    hasActiveFilters={isFiltered}
                    onClearFilters={clearFilters}
                    emptyIcon={Scale}
                    emptyTitle="Mutabakat Kaydı Bulunamadı"
                    emptyDescription="Sistemde henüz kayıtlı mutabakat veya tebliğ süreci bulunmuyor."
                    onRowClick={(row) => { setSelectedDeficiency(row); setShowDetailModal(true); }}
                />
                {filtered.length > 0 && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={filtered.length}
                        itemsPerPage={pageSize}
                        onPageChange={setCurrentPage}
                    />
                )}
            </div>

            {/* Detail & Stage Tracker Modal */}
            {showDetailModal && selectedDeficiency && (
                <Modal
                    isOpen={showDetailModal}
                    onClose={() => setShowDetailModal(false)}
                    title={
                        <div className="flex items-center gap-3">
                            <CodeBadge code={selectedDeficiency.code || selectedDeficiency.id} />
                            <span className="font-bold text-slate-800">{selectedDeficiency.title}</span>
                        </div>
                    }
                    size="lg"
                    footer={
                        <ModalFooter onCancel={() => setShowDetailModal(false)} cancelText="Kapat">
                            {isControlStaff && (selectedDeficiency.status === 'Taslak' || selectedDeficiency.status === 'Açık') && (
                                <Button variant="primary" size="sm" onClick={() => handleSendToConciliation(selectedDeficiency.id)} disabled={submitting}>
                                    Mutabakata Gönder
                                </Button>
                            )}

                            {isControlStaff && (['Uzlaşıldı', 'Uyuşmazlık'].includes(selectedDeficiency.status) || (selectedDeficiency.status === 'Mutabakata Gönderildi' && selectedDeficiency.unitResponse && selectedDeficiency.unitResponse !== 'BEKLEMEDE')) && (
                                <Button variant="primary" size="sm" onClick={() => setShowDecisionModal(true)}>
                                    Mutabakat Kararı Ver
                                </Button>
                            )}

                            {isControlStaff && ['Uzlaşıldı', 'Uyuşmazlık', 'Üst Yönetim Değerlendirmesinde', 'Mutabakata Gönderildi'].includes(selectedDeficiency.status) && selectedDeficiency.status !== 'Tebliğ Edildi' && selectedDeficiency.status !== 'Kapalı' && (
                                <Button variant="secondary" size="sm" onClick={() => handleOfficiallyNotify(selectedDeficiency.id)} disabled={submitting}>
                                    Resmen Tebliğ Et
                                </Button>
                            )}

                            {selectedDeficiency.status !== 'Kapalı' && (
                                <Button variant="outline" size="sm" onClick={() => setShowUploadModal(true)}>
                                    Kanıt Yükle
                                </Button>
                            )}
                        </ModalFooter>
                    }
                >
                    <div className="space-y-6">
                        {/* Stage Stepper */}
                        <WorkflowStepper
                            variant="cards"
                            title="İş Akış Aşamaları ve İzlenebilirlik"
                            currentIndex={getStageStep(selectedDeficiency)}
                            steps={[
                                { label: 'Taslak', detail: (selectedDeficiency.created_at || selectedDeficiency.createdAt) ? <DateDisplay date={selectedDeficiency.created_at || selectedDeficiency.createdAt} /> : '-' },
                                { label: 'Mutabakat', detail: selectedDeficiency.sentToUnitAt ? <DateDisplay date={selectedDeficiency.sentToUnitAt} /> : 'Bekliyor' },
                                { label: 'Karar', detail: selectedDeficiency.conciliationStatus || 'Karar Bekliyor' },
                                { label: 'Tebliğ', detail: selectedDeficiency.notifiedAt ? <DateDisplay date={selectedDeficiency.notifiedAt} /> : 'Yapılmadı' },
                                { label: 'Aksiyonda', detail: selectedDeficiency.status === 'Aksiyonda' ? 'Aksiyon Sürüyor' : '-' },
                                { label: 'Kapalı', detail: selectedDeficiency.closedAt ? <DateDisplay date={selectedDeficiency.closedAt} /> : '-' }
                            ]}
                        />

                        {/* Def Details Grid */}
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Sorumlu Birim', value: selectedDeficiency.responsibleUnit || selectedDeficiency.control?.department || '-' },
                                { label: 'Önem Düzeyi', value: <StatusBadge type="risk" value={selectedDeficiency.severity} /> },
                                { label: 'Durum', value: <StatusBadge type="status" value={selectedDeficiency.status} /> },
                                { label: 'Birim Yanıtı', value: <StatusBadge type="status" value={selectedDeficiency.unitResponse || 'BEKLEMEDE'} /> },
                            ]}
                        />

                        {/* Unit Response Rationale */}
                        {selectedDeficiency.unitResponseReason && (
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1 text-xs">
                                <strong>Birim Yanıt Gerekçesi:</strong>
                                <p className="text-slate-700 italic">{selectedDeficiency.unitResponseReason}</p>
                            </div>
                        )}

                        {/* Birim Mutabakat Yanıt Formu */}
                        {selectedDeficiency.status === 'Mutabakata Gönderildi' && (!selectedDeficiency.unitResponse || selectedDeficiency.unitResponse === 'BEKLEMEDE') && (
                            <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 space-y-3">
                                <h4 className="text-xs font-bold text-amber-900">Birim Mutabakat Yanıtı</h4>
                                <FormTextarea
                                    label="Yanıt Açıklaması / Gerekçe"
                                    rows={3}
                                    value={unitResponseText}
                                    onChange={(e) => setUnitResponseText(e.target.value)}
                                    placeholder="Bulgulara ilişkin birim değerlendirmenizi veya itiraz gerekçenizi yazınız..."
                                />
                                <div className="flex flex-wrap justify-end gap-2">
                                    <Button variant="primary" size="sm" disabled={submitting} onClick={() => handleSubmitResponse('KATILIYOR')}>
                                        Katılıyoruz
                                    </Button>
                                    <Button variant="secondary" size="sm" disabled={submitting} onClick={() => handleSubmitResponse('KISMEN_KATILIYOR')}>
                                        Kısmen Katılıyoruz
                                    </Button>
                                    <Button variant="danger" size="sm" disabled={submitting} onClick={() => handleSubmitResponse('KATILMIYOR')}>
                                        Katılmıyoruz
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Evidence List & Approval */}
                        {selectedDeficiency.evidences && selectedDeficiency.evidences.length > 0 && (
                            <div className="space-y-3 pt-4 border-t">
                                <h4 className="text-xs font-bold text-slate-700">Yüklenen Aksiyon Kanıtları</h4>
                                <div className="space-y-2">
                                    {selectedDeficiency.evidences.map((ev: any) => (
                                        <div key={ev.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                                            <div>
                                                <span className="font-bold text-slate-800">{ev.fileName}</span>
                                                <p className="text-slate-500">{ev.description}</p>
                                                <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                                                    <span>Yükleyen: <PersonCell name={ev.uploadedById || 'Birim Kullanıcısı'} /></span>
                                                    <span>• Durum: <StatusBadge type="status" value={ev.approvalStatus} /></span>
                                                </div>
                                            </div>
                                            {isControlStaff && ev.approvalStatus === 'BEKLEMEDE' && ev.uploadedById !== user?.id && (
                                                <Button size="sm" variant="secondary" onClick={() => { setSelectedEvidence(ev); setShowApprovalModal(true); }}>
                                                    Değerlendir
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>
            )}

            {/* Decision Modal (decideConciliation) */}
            {showDecisionModal && (
                <Modal
                    isOpen={showDecisionModal}
                    onClose={() => setShowDecisionModal(false)}
                    title="İç Kontrol Mutabakat Kararı"
                    size="md"
                    footer={
                        <ModalFooter
                            onCancel={() => setShowDecisionModal(false)}
                            onSubmit={handleDecideConciliation}
                            submitText={submitting ? 'Kaydediliyor...' : 'Kararı Kaydet'}
                            loading={submitting}
                        />
                    }
                >
                    <div className="space-y-4">
                        <CustomSelect
                            label="Karar Türü"
                            required
                            value={decisionType}
                            onChange={(val) => setDecisionType(val as any)}
                            options={[
                                { value: 'UZLASILDI', label: 'Uzlaşıldı (Mutabık Kalındı)' },
                                { value: 'UST_YONETIM', label: 'Uyuşmazlık (Üst Yönetime Sevk)' }
                            ]}
                        />

                        <FormTextarea
                            label="Karar Gerekçesi"
                            required={decisionType === 'UST_YONETIM'}
                            value={decisionReason}
                            onChange={(e) => setDecisionReason(e.target.value)}
                            placeholder="Karar açıklamasını ve görüşlerinizi yazınız..."
                            rows={3}
                        />
                    </div>
                </Modal>
            )}

            {/* Upload Evidence Modal (uploadEvidence) */}
            {showUploadModal && (
                <Modal
                    isOpen={showUploadModal}
                    onClose={() => setShowUploadModal(false)}
                    title="Aksiyon / Test Kanıtı Yükle"
                    size="md"
                    footer={
                        <ModalFooter
                            onCancel={() => setShowUploadModal(false)}
                            onSubmit={handleUploadEvidence}
                            submitText={submitting ? 'Yükleniyor...' : 'Kanıtı Kaydet'}
                            loading={submitting}
                        />
                    }
                >
                    <div className="space-y-4">
                        <FormInput
                            label="Dosya Adı"
                            required
                            type="text"
                            value={evidenceFileName}
                            onChange={(e) => setEvidenceFileName(e.target.value)}
                            placeholder="Örn: Prosedür_Revizyon_Onayı.pdf"
                        />

                        <FormTextarea
                            label="Kanıt Açıklaması"
                            required
                            value={evidenceDesc}
                            onChange={(e) => setEvidenceDesc(e.target.value)}
                            placeholder="Giderilen eksiklik ve tamamlanan aksiyon detayları..."
                            rows={3}
                        />

                        <FormInput
                            label="Dosya Yolu / Bağlantı"
                            type="text"
                            value={evidenceFilePath}
                            onChange={(e) => setEvidenceFilePath(e.target.value)}
                            placeholder="/uploads/evidences/file.pdf"
                        />
                    </div>
                </Modal>
            )}

            {/* Approve Evidence Modal (approveEvidence with self-approval rule) */}
            {showApprovalModal && selectedEvidence && (
                <Modal
                    isOpen={showApprovalModal}
                    onClose={() => setShowApprovalModal(false)}
                    title="Kanıt Değerlendirme Kararı"
                    size="md"
                    footer={
                        <ModalFooter
                            onCancel={() => setShowApprovalModal(false)}
                            onSubmit={handleApproveEvidence}
                            submitText={submitting ? 'İşleniyor...' : 'Kararı Onayla'}
                            loading={submitting}
                            disabled={selectedEvidence.uploadedById === user?.id}
                        />
                    }
                >
                    <div className="space-y-4">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                            <div><strong>Kanıt:</strong> {selectedEvidence.fileName}</div>
                            <div className="flex items-center gap-1">
                                <strong>Yükleyen:</strong> <PersonCell name={selectedEvidence.uploadedById || 'Birim Kullanıcısı'} />
                            </div>
                        </div>

                        {selectedEvidence.uploadedById === user?.id && (
                            <div className="p-3 bg-slate-100 border border-slate-300 text-slate-800 rounded-xl text-xs flex items-center gap-2 font-medium">
                                <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                                <span>Kendi yüklediğiniz kanıtı onaylayamazsınız. Başka bir kontrol yöneticisinin incelemesi gerekmektedir.</span>
                            </div>
                        )}

                        <CustomSelect
                            label="Onay Kararı"
                            required
                            value={approvalStatus}
                            onChange={(val) => setApprovalStatus(val as any)}
                            options={[
                                { value: 'ONAYLANDI', label: 'Onayla & Eksikliği Kapat' },
                                { value: 'REDDEDILDI', label: 'Reddet (Yetersiz Kanıt)' }
                            ]}
                        />

                        {approvalStatus === 'REDDEDILDI' && (
                            <FormTextarea
                                label="Red Gerekçesi"
                                required
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                placeholder="Kanıtın neden yetersiz olduğunu yazınız..."
                                rows={3}
                            />
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
}
