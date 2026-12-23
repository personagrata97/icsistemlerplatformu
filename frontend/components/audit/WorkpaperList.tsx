import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import React, { useState, useEffect, useRef } from 'react';
import { auditApi, API_BASE_URL } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import SectionHeader from '@/components/ui/SectionHeader';
import LoadingState from '@/components/ui/LoadingState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { FileText, CheckCircle, Trash2, Eye, Plus, Copy, History, Download, X, Paperclip, Calendar, RotateCcw, Upload, MessageSquare } from 'lucide-react';
import Button from '@/components/ui/Button';
import { formatDate } from '@/lib/audit-utils';
import { extractDownloadFileName } from '@/lib/export-utils';
import ConfirmModal from '../ConfirmModal';
import Modal from '../ui/Modal';
import ModalFooter from '../ui/ModalFooter';
import DataTable, { Column } from '@/components/ui/DataTable';
import Tooltip from '@/components/ui/Tooltip';
import TableActions from '@/components/ui/TableActions';
import PersonCell from '@/components/ui/PersonCell';
import { FileUpload } from '@/components/ui/FileUpload';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';

interface WorkpaperListProps {
    auditId: string;
    currentUser: any;
}

const buildWorkpaperEndpointUrl = (relativeUrl: string) => {
    if (!relativeUrl) return '';
    if (/^https?:\/\//i.test(relativeUrl)) return relativeUrl;

    let finalUrl = relativeUrl;
    if (!finalUrl.startsWith('/api/v1') && !finalUrl.startsWith('api/v1')) {
        finalUrl = `/api/v1${finalUrl.startsWith('/') ? '' : '/'}${finalUrl}`;
    } else if (finalUrl.startsWith('api/v1')) {
        finalUrl = `/${finalUrl}`;
    }

    return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${finalUrl}`;
};

const fetchWorkpaperBlob = async (relativeUrl: string, filename: string, mode: 'view' | 'download') => {
    const endpoint = buildWorkpaperEndpointUrl(relativeUrl);
    if (!endpoint) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    const apiOrigin = API_BASE_URL.replace(/\/api(\/v1)?\/?$/, '');
    const isTrusted = endpoint.startsWith(apiOrigin) || (typeof window !== 'undefined' && endpoint.startsWith(window.location.origin));
    const res = await fetch(endpoint, {
        headers: token && isTrusted ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Çalışma kâğıdı dosyasına erişilemedi.');
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    if (mode === 'view') {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } else {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = extractDownloadFileName(res.headers.get('content-disposition'), filename || 'Çalışma Kağıdı');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60_000);
};

export default function WorkpaperList({ auditId, currentUser }: WorkpaperListProps) {
    const { showToast } = useToast();
    const [workpapers, setWorkpapers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [templates, setTemplates] = useState<any[]>([]);
    const [showTemplatesModal, setShowTemplatesModal] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: string | null }>({ isOpen: false, id: null });
    const [historyModal, setHistoryModal] = useState<{ isOpen: boolean, workpaper: any, history: any[], loading: boolean }>({ isOpen: false, workpaper: null, history: [], loading: false });
    const [revisionModal, setRevisionModal] = useState<{ isOpen: boolean; workpaper: any | null; note: string; submitting: boolean }>({ isOpen: false, workpaper: null, note: '', submitting: false });
    const [notesModal, setNotesModal] = useState<{ isOpen: boolean; workpaper: any | null }>({ isOpen: false, workpaper: null });
    const [reuploadWpId, setReuploadWpId] = useState<string | null>(null);
    const [showNewUploadModal, setShowNewUploadModal] = useState(false);
    const [pendingWpFile, setPendingWpFile] = useState<File | null>(null);

    const handleRequestRevisionSubmit = async () => {
        if (!revisionModal.workpaper) return;
        if (!revisionModal.note.trim()) {
            showToast('Lütfen revizyon gerekçesini / açıklamasını yazınız.', 'warning');
            return;
        }
        try {
            setRevisionModal(prev => ({ ...prev, submitting: true }));
            await auditApi.requestWorkpaperRevision(revisionModal.workpaper.id, revisionModal.note.trim());
            showToast('Çalışma kağıdı revizyon talebiyle hazırlayana iade edildi.', 'success');
            setRevisionModal({ isOpen: false, workpaper: null, note: '', submitting: false });
            loadWorkpapers();
        } catch (err: any) {
            showToast(err?.message || 'Revizyon talebi iletilemedi.', 'error');
            setRevisionModal(prev => ({ ...prev, submitting: false }));
        }
    };

    const handleConfirmReupload = async () => {
        if (!pendingWpFile || !reuploadWpId) return;
        try {
            setLoading(true);
            await auditApi.updateWorkpaperFile(reuploadWpId, pendingWpFile);
            showToast('Revize çalışma kağıdı yüklendi ve yeniden gözden geçirmeye hazır hale getirildi.', 'success');
            setReuploadWpId(null);
            setPendingWpFile(null);
            loadWorkpapers();
        } catch (err: any) {
            showToast(err?.message || 'Revize dosya yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleViewHistory = async (wp: any) => {
        setHistoryModal({ isOpen: true, workpaper: wp, history: [], loading: true });
        try {
            const data = await auditApi.getWorkpaperHistory(wp.id);
            setHistoryModal(prev => ({ ...prev, history: data || [], loading: false }));
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Geçmiş yüklenemedi'), 'error');
            setHistoryModal(prev => ({ ...prev, loading: false }));
        }
    };

    useEffect(() => {
        loadWorkpapers();
    }, [auditId]);

    const loadWorkpapers = async () => {
        try {
            const raw: any = await auditApi.getWorkpapers(auditId);
            const items = Array.isArray(raw) ? raw : (raw?.items || raw?.workpapers || []);
            setWorkpapers(items);
        } catch (err) {
            console.error(err);
            setWorkpapers([]);
        } finally {
            setLoading(false);
        }
    };

    const loadTemplates = async () => {
        try {
            const data = await auditApi.getWorkpaperTemplates();
            setTemplates(data);
        } catch (err) {
            console.error('Failed to load templates:', err);
        }
    };

    const handleAddFromTemplate = async (templateId: string) => {
        try {
            setLoading(true);
            await auditApi.createWorkpaperFromTemplate(auditId, templateId);
            showToast('Çalışma kağıdı şablondan oluşturuldu', 'success');
            setShowTemplatesModal(false);
            loadWorkpapers();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İşlem başarısız'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSignOff = async (id: string) => {
        try {
            await auditApi.signOffWorkpaper(id);
            showToast('Çalışma kağıdı gözden geçirildi olarak işaretlendi', 'success');
            loadWorkpapers();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'İşlem başarısız'), 'error');
        }
    };

    const handleSupervisorApprove = async (id: string) => {
        try {
            await auditApi.approveWorkpaperAsSupervisor(id);
            showToast('Çalışma kağıdı süpervizör tarafından onaylandı', 'success');
            loadWorkpapers();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Onay işlemi başarısız', 'error');
        }
    };

    const handleDeleteClick = (id: string) => {
        setDeleteConfirm({ isOpen: true, id });
    };

    const handleConfirmDelete = async () => {
        if (!deleteConfirm.id) return;
        try {
            await auditApi.deleteWorkpaper(deleteConfirm.id);
            setWorkpapers(prev => prev.filter(w => w.id !== deleteConfirm.id));
            showToast('Çalışma kağıdı silindi', 'success');
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Silinemedi'), 'error');
        } finally {
            setDeleteConfirm({ isOpen: false, id: null });
        }
    };

    const handleConfirmNewUpload = async () => {
        if (!pendingWpFile) return;

        try {
            setLoading(true);
            await auditApi.uploadWorkpaper(auditId, pendingWpFile, 'Genel');
            showToast('Çalışma kağıdı yüklendi', 'success');
            setShowNewUploadModal(false);
            setPendingWpFile(null);
            loadWorkpapers();
        } catch (err) {
            console.error(err);
            showToast(getUserErrorMessage(err, 'Yükleme başarısız'), 'error');
        } finally {
            setLoading(false);
        }
    };

    // Column definitions for DataTable
    const columns: Column<any>[] = [
        {
            key: 'title',
            header: 'Başlık / Dosya',
            sortable: true,
            align: 'left',
            render: (wp: any) => (
                <div className="flex items-center">
                    <FileText className="h-5 w-5 text-gray-400 mr-3" />
                    <div>
                        <div className="cell-title group-hover:text-primary transition-colors">{wp.title}</div>
                        <div className="cell-subtitle flex items-center gap-2 mt-0.5">
                            {wp.refCode && <span className="tabular-nums font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">{wp.refCode}</span>}
                            <span>{wp.fileType}</span>
                        </div>
                    </div>
                </div>
            )
        },
        {
            key: 'preparer',
            header: 'Hazırlayan',
            sortable: true,
            align: 'left',
            render: (wp: any) => (
                <div className="flex flex-col gap-1.5">
                    <PersonCell name={wp.preparer?.displayName || 'Bilinmiyor'} className="!w-auto" />
                    <div className="cell-date flex items-center gap-1.5 justify-start">
                        <Calendar size={14} className="text-gray-400" />
                        {formatDate(wp.preparedAt)}
                    </div>
                </div>
            )
        },
        {
            key: 'status',
            header: 'Durum',
            sortable: true,
            width: '170px',
            align: 'center',
            render: (wp: any) => {
                const label = wp.status || 'Taslak';
                const noteCount = Array.isArray(wp.notes) ? wp.notes.length : 0;

                return (
                    <div className="flex flex-col items-center gap-1">
                        <div className="inline-flex items-center gap-1.5">
                            <StatusBadge value={label} size="sm" />
                            <span className="text-[11px] font-semibold text-slate-500">v{wp.version || 1}</span>
                        </div>
                        {noteCount > 0 && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                leftIcon={<MessageSquare size={12} />}
                                onClick={(e) => { e.stopPropagation(); setNotesModal({ isOpen: true, workpaper: wp }); }}
                                className="!h-auto !py-0.5 !px-1.5 text-[11px] font-medium text-amber-700 hover:text-amber-900 hover:bg-amber-50 hover:underline"
                            >
                                {noteCount} Revizyon Notu
                            </Button>
                        )}
                    </div>
                );
            }
        },
        {
            key: 'reviewer',
            header: 'Gözden Geçiren',
            sortable: true,
            align: 'left',
            render: (wp: any) => wp.reviewer ? (
                <div className="flex flex-col gap-1.5">
                    <PersonCell name={wp.reviewer.displayName} className="!w-auto" />
                    <div className="cell-date flex items-center gap-1.5 justify-start">
                        <Calendar size={14} className="text-gray-400" />
                        {formatDate(wp.reviewedAt)}
                    </div>
                </div>
            ) : (
                <span className="text-sm text-gray-400 px-3">-</span>
            )
        },
        {
            key: 'supervisor',
            header: 'Süpervizör',
            sortable: true,
            align: 'left',
            render: (wp: any) => wp.supervisor ? (
                <div className="flex flex-col gap-1.5">
                    <PersonCell name={wp.supervisor.displayName} className="!w-auto" />
                    <div className="cell-date flex items-center gap-1.5 justify-start">
                        <Calendar size={14} className="text-gray-400" />
                        {formatDate(wp.supervisorApprovedAt)}
                    </div>
                </div>
            ) : (
                <span className="text-sm text-gray-400 px-3">-</span>
            )
        },
        {
            key: 'actions',
            header: 'İşlemler',
            width: '200px',
            align: 'center',
            render: (wp: any) => (
                <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                    <TableActions items={[
                        { label: 'Görüntüle', icon: Eye, onClick: () => fetchWorkpaperBlob(wp.fileUrl, wp.title, 'view').catch((e) => showToast(e?.message || 'Dosya açılamadı', 'error')) },
                        { label: 'İndir', icon: Download, onClick: () => fetchWorkpaperBlob(wp.fileUrl, wp.title, 'download').catch((e) => showToast(e?.message || 'Dosya indirilemedi', 'error')) },
                        { label: 'Versiyon Geçmişi', icon: History, onClick: () => handleViewHistory(wp) },
                        ...(Array.isArray(wp.notes) && wp.notes.length > 0 ? [{ label: 'Revizyon Notlarını Gör', icon: MessageSquare, onClick: () => setNotesModal({ isOpen: true, workpaper: wp }) }] : []),
                        ...(['Revizyon Bekliyor', 'Revizyon Gerekli', 'Revize İste'].includes(wp.status) ? [{
                            yetki: 'AUDIT:EDIT' as const, label: 'Revize Versiyon Yükle',
                            icon: Upload,
                            variant: 'default' as const,
                            onClick: () => {
                                setPendingWpFile(null);
                                setReuploadWpId(wp.id);
                            }
                        }] : []),
                        ...(['Taslak', 'Revizyon Bekliyor'].includes(wp.status) && wp.preparerId !== currentUser?.id ? [{ yetki: 'AUDIT:EDIT' as const, label: 'Gözden Geçir', icon: CheckCircle, variant: 'success' as const, onClick: () => handleSignOff(wp.id) }] : []),
                        ...(wp.status === 'Gözden Geçirildi' && wp.reviewerId !== currentUser?.id && wp.preparerId !== currentUser?.id ? [{ yetki: ['AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT'] as const, label: 'Süpervizör Onayı', icon: CheckCircle, variant: 'success' as const, onClick: () => handleSupervisorApprove(wp.id) }] : []),
                        ...(['Taslak', 'Gözden Geçirildi'].includes(wp.status) && wp.preparerId !== currentUser?.id ? [{ yetki: ['AUDIT:FINDING_SUPERVISE', 'AUDIT:EDIT'] as const, label: 'Revizyon İste', icon: RotateCcw, variant: 'warning' as const, onClick: () => setRevisionModal({ isOpen: true, workpaper: wp, note: '', submitting: false }) }] : []),
                        ...(!['Gözden Geçirildi', 'Onaylandı'].includes(wp.status) ? [
                            { type: 'divider' as const },
                            { yetki: 'AUDIT:EDIT' as const, label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => handleDeleteClick(wp.id) }
                        ] : [])
                    ]} />
                </div>
            )
        }
    ];

    const hasOpenModal = showNewUploadModal || !!reuploadWpId || showTemplatesModal || historyModal.isOpen || revisionModal.isOpen || notesModal.isOpen;
    if (loading && workpapers.length === 0 && !hasOpenModal) return <LoadingState message="Çalışma kâğıtları yükleniyor..." />;

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <SectionHeader
                title="Çalışma Kâğıtları"
                subtitle="Denetim süresince oluşturulan çalışma kâğıtları, şablonlar ve gözden geçirme notları"
                icon={Paperclip}
                rightContent={
                    <div className="flex gap-2">
                        <Button
                            yetki="AUDIT:CREATE"
                            onClick={() => {
                                loadTemplates();
                                setShowTemplatesModal(true);
                            }}
                            variant="secondary"
                            size="sm"
                            leftIcon={<Copy size={15} />}
                        >
                            Şablondan Ekle
                        </Button>
                        <Button
                            yetki="AUDIT:CREATE"
                            variant="primary"
                            size="sm"
                            leftIcon={<Plus size={15} />}
                            onClick={() => {
                                setPendingWpFile(null);
                                setShowNewUploadModal(true);
                            }}
                        >
                            Yeni Yükle
                        </Button>
                    </div>
                }
            />

            <DataTable
                columns={columns}
                data={workpapers}
                loading={loading}
                rowKey="id"
                paginated={false}
                emptyTitle="Çalışma Kağıdı Bulunamadı"
                emptyDescription="Henüz çalışma kağıdı eklenmemiş."
                className="border-none shadow-none rounded-none"
                hoverable={true}
                striped={true}
            />

            {/* Templates Selection Modal */}
            <Modal
                isOpen={showTemplatesModal}
                onClose={() => setShowTemplatesModal(false)}
                title="Şablon Seçiniz"
                size="lg"
                footer={<ModalFooter onCancel={() => setShowTemplatesModal(false)} cancelText="Kapat" />}
            >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {templates.map((tpl) => (
                        <div
                            key={tpl.id}
                            className="p-4 border border-gray-200 rounded-lg hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group"
                            onClick={() => handleAddFromTemplate(tpl.id)}
                        >
                            <div className="flex items-start justify-between">
                                <div className="flex gap-3">
                                    <div className="p-2 bg-gray-100 rounded text-gray-600 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                        <FileText size={20} />
                                    </div>
                                    <div>
                                        <h4 className="font-semibold text-gray-900">{tpl.name}</h4>
                                        <p className="text-xs text-gray-500 mt-1">{tpl.description || 'Bilgi yok'}</p>
                                        <div className="flex gap-2 mt-2">
                                            <StatusBadge value={tpl.category} size="sm" />
                                            <StatusBadge value={tpl.format} size="sm" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                    {templates.length === 0 && (
                        <div className="col-span-full text-center py-8">
                            <p className="text-gray-500 mb-4">Henüz şablon bulunamadı.</p>
                            <Button
                                yetki="AUDIT:QUALITY_MANAGE"
                                onClick={async () => {
                                    await auditApi.seedWorkpaperTemplates();
                                    loadTemplates();
                                }}
                                variant="primary"
                                size="sm"
                            >
                                Örnek Şablonları Yükle
                            </Button>
                        </div>
                    )}
                </div>
            </Modal>

            {/* Confirm Delete Modal */}
            <ConfirmModal
                isOpen={deleteConfirm.isOpen}
                onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
                onConfirm={handleConfirmDelete}
                title="Çalışma Kağıdını Sil"
                message="Bu çalışma kağıdını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Evet, Sil"
                type="danger"
            />
            {/* History Modal */}
            <Modal
                isOpen={historyModal.isOpen}
                onClose={() => setHistoryModal({ ...historyModal, isOpen: false })}
                title={`Versiyon Geçmişi - ${historyModal.workpaper?.title || ''}`}
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setHistoryModal({ ...historyModal, isOpen: false })}
                        cancelText="Kapat"
                    />
                }
            >
                {historyModal.loading ? (
                    <div className="flex justify-center items-center py-10">
                        <LoadingSpinner size="md" />
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="bg-blue-50/50 p-4 rounded-lg flex justify-between items-center border border-blue-100">
                            <div>
                                <h4 className="font-semibold text-gray-800 text-sm">Güncel Versiyon (v{historyModal.workpaper?.version || 1})</h4>
                                <p className="text-xs text-gray-500 mt-1">
                                    En son {formatDate(historyModal.workpaper?.updated_at)} tarihinde güncellendi.
                                </p>
                            </div>
                            <Button
                                onClick={() => fetchWorkpaperBlob(historyModal.workpaper?.fileUrl, historyModal.workpaper?.title || 'calisma_kagidi', 'view').catch((e) => showToast(e?.message || 'Dosya açılamadı', 'error'))}
                                variant="primary"
                                size="sm"
                                leftIcon={<Download size={16} />}
                                className="gap-2"
                            >
                                İndir / Görüntüle
                            </Button>
                        </div>

                        <h4 className="font-medium text-gray-700 text-sm mt-4 border-b pb-2">Eski Versiyonlar ({historyModal.history.length})</h4>

                        {historyModal.history.length === 0 ? (
                            <div className="text-center py-6 text-gray-500 text-sm">Bu çalışma kâğıdı kaydına ait eski bir versiyon bulunmuyor.</div>
                        ) : (
                            <div className="space-y-3 max-h-96 overflow-y-auto px-1.5 py-1 -mx-1.5">
                                {historyModal.history.map((h, index) => (
                                    <div key={h.id || index} className="p-3 border border-gray-100 rounded-lg hover:bg-gray-50 transition-colors flex justify-between items-start">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <StatusBadge value={`v${h.version}`} size="sm" />
                                                <span className="text-sm font-medium text-gray-800">{h.storedFileName || historyModal.workpaper?.title}</span>
                                            </div>
                                            <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                                                <span><span className="font-medium text-gray-700">İşlem:</span> {h.changeReason || 'Versiyon güncellendi'}</span>
                                                {h.createdAt && <span>• {formatDate(h.createdAt)}</span>}
                                            </div>
                                        </div>
                                        <Tooltip content="Versiyonu Görüntüle / İndir">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => fetchWorkpaperBlob(h.fileUrl, h.storedFileName || historyModal.workpaper?.title || 'versiyon', 'download').catch((e) => showToast(e?.message || 'Dosya indirilemedi', 'error'))}
                                                leftIcon={<Download size={16} />}
                                            />
                                        </Tooltip>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Merkezi Çalışma Kağıdı Yükleme / Revize Yükleme Modalı */}
            <Modal
                isOpen={showNewUploadModal || !!reuploadWpId}
                onClose={() => {
                    setShowNewUploadModal(false);
                    setReuploadWpId(null);
                    setPendingWpFile(null);
                }}
                title={reuploadWpId ? 'Revize Çalışma Kâğıdı Yükle' : 'Yeni Çalışma Kâğıdı Yükle'}
                size="md"
                footer={
                    <ModalFooter
                        onCancel={() => {
                            setShowNewUploadModal(false);
                            setReuploadWpId(null);
                            setPendingWpFile(null);
                        }}
                        submitText="Yükle ve Kaydet"
                        loading={loading}
                        disabled={!pendingWpFile || loading}
                        onSubmit={() => {
                            if (reuploadWpId) {
                                handleConfirmReupload();
                            } else {
                                handleConfirmNewUpload();
                            }
                        }}
                    />
                }
            >
                <FileUpload
                    multiple={false}
                    maxSizeMB={50}
                    label="Çalışma Kâğıdı Dosyası *"
                    description="Çalışma kâğıdı dosyasını (Excel, Word, PDF) buraya bırakın veya tıklayarak seçin"
                    onFileSelect={(files) => setPendingWpFile(files?.[0] || null)}
                />
            </Modal>

            {/* Revizyon İsteme Modalı */}
            <Modal
                isOpen={revisionModal.isOpen}
                onClose={() => setRevisionModal({ isOpen: false, workpaper: null, note: '', submitting: false })}
                title={`Revizyon Talebi: ${revisionModal.workpaper?.title || ''}`}
                size="md"
                footer={
                    <ModalFooter
                        onCancel={() => setRevisionModal({ isOpen: false, workpaper: null, note: '', submitting: false })}
                        submitText="Revizyon İste ve İade Et"
                        loading={revisionModal.submitting}
                        disabled={revisionModal.submitting}
                        onSubmit={handleRequestRevisionSubmit}
                    />
                }
            >
                <div className="space-y-4">
                    <p className="text-sm text-gray-600">
                        Çalışma kağıdı <strong>Revizyon Bekliyor</strong> durumuna alınacak ve hazırlayan müfettişe bildirim gönderilecektir.
                    </p>
                    <FormTextarea
                        label="Revizyon Gerekçesi / Açıklaması *"
                        rows={4}
                        value={revisionModal.note}
                        onChange={(e: any) => setRevisionModal(prev => ({ ...prev, note: e.target.value }))}
                        placeholder="Eksik kanıt, yeniden hesaplama veya düzeltilmesi gereken hususları detaylı belirtiniz..."
                    />
                </div>
            </Modal>

            {/* Revizyon Notları Geçmişi Modalı */}
            <Modal
                isOpen={notesModal.isOpen}
                onClose={() => setNotesModal({ isOpen: false, workpaper: null })}
                title={`Gözden Geçirme ve Revizyon Notları: ${notesModal.workpaper?.title || ''}`}
                size="md"
                footer={
                    <ModalFooter
                        onCancel={() => setNotesModal({ isOpen: false, workpaper: null })}
                        cancelText="Kapat"
                    />
                }
            >
                <div className="space-y-3 max-h-96 overflow-y-auto">
                    {Array.isArray(notesModal.workpaper?.notes) && notesModal.workpaper.notes.length > 0 ? (
                        notesModal.workpaper.notes.map((n: any, idx: number) => (
                            <div key={n.id || idx} className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg">
                                <div className="flex justify-between items-center text-xs text-amber-900 font-semibold mb-1">
                                    <span>{n.authorName || 'İnceleyen'}</span>
                                    <span>{formatDate(n.created_at || n.createdAt)}</span>
                                </div>
                                <p className="text-sm text-gray-800 whitespace-pre-wrap">{n.text}</p>
                            </div>
                        ))
                    ) : (
                        <p className="text-sm text-gray-500 text-center py-6">Henüz revizyon notu bulunmuyor.</p>
                    )}
                </div>
            </Modal>
        </div>
    );
}
