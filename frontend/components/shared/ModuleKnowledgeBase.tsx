'use client';

import React, { useState, useEffect } from 'react';
import { LucideIcon, Download, FileText, Eye, Trash2 } from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import PageToolbar from '@/components/ui/PageToolbar';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { DateDisplay } from '@/components/ui/DateDisplay';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import useUrlTab from '@/hooks/useUrlTab';

export interface KnowledgeBaseTab {
    id: string;
    label: string;
    icon: LucideIcon;
}

interface ModuleKnowledgeBaseProps {
    title: string;
    subtitle: string;
    tabs: KnowledgeBaseTab[];
    defaultTab?: string;
    manageRoles: string[];
    onHeaderSync?: (title: string, subtitle: string) => void;
}

export default function ModuleKnowledgeBase({
    title,
    subtitle,
    tabs,
    defaultTab,
    manageRoles,
    onHeaderSync,
}: ModuleKnowledgeBaseProps) {
    const { showToast } = useToast();
    const { user, hasRole } = useAuth();

    const [documents, setDocuments] = useState<any[]>([]);
    const [staff, setStaff] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useUrlTab(tabs.map(t => t.id), defaultTab || tabs[0]?.id || 'MEVZUAT');
    const [searchTerm, setSearchTerm] = useState('');
    const [filterUploader, setFilterUploader] = useState<string[]>([]);
    const [filterYear, setFilterYear] = useState<string[]>([]);
    const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<any | null>(null);

    const [previewDoc, setPreviewDoc] = useState<any | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [pendingDocFile, setPendingDocFile] = useState<File | null>(null);
    const [pendingDocTitle, setPendingDocTitle] = useState('');

    const canManageDocs =
        hasRole('ADMIN') ||
        hasRole('SUPER_ADMIN') ||
        hasRole('SYSTEM_ADMIN') ||
        manageRoles.some((r) => hasRole(r));

    useEffect(() => {
        onHeaderSync?.(title, subtitle);
    }, [title, subtitle, onHeaderSync]);

    useEffect(() => {
        loadStaff();
    }, []);

    useEffect(() => {
        loadDocuments();
    }, [activeTab, page]);

    useEffect(() => {
        return () => {
            if (previewBlobUrl) {
                window.URL.revokeObjectURL(previewBlobUrl);
            }
        };
    }, [previewBlobUrl]);

    const loadDocuments = async (showOverlay = true) => {
        try {
            if (showOverlay) setLoading(true);
            const data = await auditApi.getDocuments(activeTab, { page, pageSize: 10 });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setDocuments(items);
            setTotalItems(data?.total ?? items.length);
        } catch (error: any) {
            console.error('Doküman yükleme hatası:', error);
            showToast('Dokümanlar yüklenirken hata oluştu: ' + (error?.message || 'Bilinmeyen hata'), 'error');
            setDocuments([]);
            setTotalItems(0);
        } finally {
            setLoading(false);
        }
    };

    const loadStaff = async () => {
        try {
            const data = await auditApi.getStaff();
            const staffItems = data?.items || (Array.isArray(data) ? data : []);
            setStaff(staffItems);
        } catch {
            // Opsiyonel filtre zenginleştirme
        }
    };

    const handleDownload = async (doc: any) => {
        try {
            await auditApi.downloadDocument(doc.id, doc.fileName || doc.title || 'Doküman');
            showToast('Doküman indirildi.', 'success');
        } catch (error: any) {
            showToast('İndirme hatası: ' + (error?.message || 'Dosya indirilemedi'), 'error');
        }
    };

    const handleView = async (doc: any) => {
        try {
            setPreviewLoading(true);
            if (previewBlobUrl) {
                window.URL.revokeObjectURL(previewBlobUrl);
                setPreviewBlobUrl(null);
            }
            const meta = await auditApi.previewDocument(doc.id);
            setPreviewDoc(meta);
            if (meta.previewType === 'binary') {
                const blobUrl = await auditApi.getDocumentViewBlobUrl(doc.id);
                setPreviewBlobUrl(blobUrl);
            }
        } catch (error: any) {
            showToast('Önizleme hatası: ' + (error?.message || 'Dosya görüntülenemedi'), 'error');
            setPreviewDoc(null);
        } finally {
            setPreviewLoading(false);
        }
    };

    const closePreviewModal = () => {
        if (previewBlobUrl) {
            window.URL.revokeObjectURL(previewBlobUrl);
            setPreviewBlobUrl(null);
        }
        setPreviewDoc(null);
    };

    const handleDelete = async () => {
        if (!confirmDeleteDoc) return;
        try {
            setLoading(true);
            await auditApi.deleteDocument(confirmDeleteDoc.id);
            showToast('Doküman silindi.', 'success');
            loadDocuments(false);
        } catch (error: any) {
            showToast('Silme hatası: ' + (error?.message || 'Silinemedi'), 'error');
        } finally {
            setConfirmDeleteDoc(null);
            setLoading(false);
        }
    };

    const formatFileSize = (bytes: number) => {
        if (!bytes || bytes === 0) return '0 KB';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const handleUploadClick = () => {
        setPendingDocFile(null);
        setPendingDocTitle('');
        setShowUploadModal(true);
    };

    const handleConfirmUpload = async () => {
        if (!pendingDocFile) return;
        try {
            setLoading(true);
            const formData = new FormData();
            formData.append('file', pendingDocFile);
            formData.append('category', activeTab);
            formData.append('title', pendingDocTitle.trim() || pendingDocFile.name.split('.').slice(0, -1).join('.'));

            await auditApi.uploadDocument(formData);
            showToast('Doküman başarıyla yüklendi.', 'success');
            setShowUploadModal(false);
            setPendingDocFile(null);
            setPendingDocTitle('');
            loadDocuments();
        } catch (error: any) {
            showToast('Yükleme hatası: ' + (error?.message || 'Yüklenemedi'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const filteredDocs = documents.filter((doc) => {
        const docCategory = doc.category || activeTab;
        const matchesTab = docCategory === activeTab;
        const docTitle = doc.name || doc.title || '';
        const matchesTerm = docTitle.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));

        const uploadedBy = doc.uploadedBy || 'Sistem';
        const matchesUploader = filterUploader.length === 0 || filterUploader.includes(uploadedBy);

        const uploadDate = doc.uploadedAt || doc.createdAt || doc.uploadDate || new Date().toISOString();
        const docYear = new Date(uploadDate).getFullYear().toString();
        const matchesYear = filterYear.length === 0 || filterYear.includes(docYear);

        return matchesTab && matchesTerm && matchesUploader && matchesYear;
    });

    const uploaders = Array.from(
        new Set(
            [
                ...documents.map((d) => d.uploadedBy || 'Sistem'),
                ...staff.map((s) => s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim()),
            ].filter(Boolean)
        )
    )
        .sort()
        .map((name) => ({ value: name, label: name }));

    const years = Array.from(
        new Set(
            documents.map((d) =>
                new Date(d.uploadedAt || d.createdAt || d.uploadDate || Date.now()).getFullYear().toString()
            )
        )
    )
        .sort()
        .reverse()
        .map((y) => ({ value: y, label: y }));

    return (
        <div className="space-y-6">
            <PageHeader title={title} subtitle={subtitle} />

            <div className="mb-2">
                <SegmentedTabs
                    tabs={tabs.map((t) => ({ id: t.id, label: t.label, icon: t.icon }))}
                    activeTab={activeTab}
                    onChange={(id) => {
                        setActiveTab(id);
                        setPage(1);
                    }}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Belge ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={() => loadDocuments(false)}
                showAddButton={canManageDocs}
                onAddClick={handleUploadClick}
                addButtonText="Doküman Ekle"
                filters={
                    <DataFilterPanel
                        data={documents}
                        onClear={() => {
                            setFilterUploader([]);
                            setFilterYear([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'uploader',
                                label: 'Yükleyen',
                                accessor: (d: any) => d.uploadedBy || 'Sistem',
                                value: filterUploader,
                                onChange: setFilterUploader,
                                staticOptions: uploaders
                            },
                            {
                                id: 'year',
                                label: 'Yıl',
                                accessor: (d: any) => new Date(d.uploadedAt || d.createdAt || d.uploadDate || Date.now()).getFullYear().toString(),
                                value: filterYear,
                                onChange: setFilterYear,
                                staticOptions: years
                            }
                        ]}
                    />
                }
            />

            <DataTable
                rowKey="id"
                data={filteredDocs}
                loading={loading}
                onRowClick={(doc: any) => handleView(doc)}
                emptyIcon={FileText}
                emptyTitle="Doküman Bulunamadı"
                emptyDescription="Seçili kategoride veya sistemde kayıtlı bir doküman bulunmuyor."
                searchTerm={searchTerm}
                hasActiveFilters={Boolean(searchTerm.trim() !== '' || filterUploader.length > 0 || filterYear.length > 0)}
                onClearFilters={() => {
                    setSearchTerm('');
                    setFilterUploader([]);
                    setFilterYear([]);
                }}
                paginated={true}
                manualPagination={true}
                currentPage={page}
                totalItems={totalItems}
                onPageChange={setPage}
                itemsPerPage={10}
                columns={[
                    {
                        key: 'title',
                        header: 'Doküman Adı',
                        sortable: true,
                        render: (doc: any) => (
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                                    <FileText className="text-gray-500 w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <span className="cell-title">{doc.name || doc.title}</span>
                                    {doc.fileName && doc.fileName !== (doc.name || doc.title) && (
                                        <span className="text-[11px] text-slate-400">{doc.fileName}</span>
                                    )}
                                </div>
                            </div>
                        ),
                    },
                    {
                        key: 'fileSize',
                        header: 'Boyut',
                        type: 'filesize',
                        sortable: true,
                        align: 'center' as const,
                        width: '120px',
                    },
                    {
                        key: 'uploadedBy',
                        header: 'Yükleyen',
                        type: 'user',
                        sortable: true,
                        align: 'center' as const,
                        width: '180px',
                    },
                    {
                        key: 'uploadedAt',
                        header: 'Tarih',
                        type: 'date',
                        sortable: true,
                        align: 'center' as const,
                        width: '140px',
                        render: (doc: any) => (
                            <DateDisplay date={doc.uploadedAt || doc.createdAt || doc.uploadDate} />
                        ),
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        sortable: false,
                        align: 'center',
                        width: '120px',
                        render: (doc: any) => (
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                <TableActions
                                    items={[
                                        { label: 'İncele', icon: Eye, onClick: () => handleView(doc) },
                                        { label: 'İndir', icon: Download, onClick: () => handleDownload(doc) },
                                        ...(canManageDocs
                                            ? [{ label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => setConfirmDeleteDoc(doc) }]
                                            : []),
                                    ]}
                                />
                            </div>
                        ),
                    },
                ]}
            />

            {/* Doküman Önizleme Modalı */}
            <Modal
                isOpen={Boolean(previewDoc || previewLoading)}
                onClose={closePreviewModal}
                title={previewDoc?.title || previewDoc?.fileName || 'Doküman Önizleme'}
                size="xl"
                footer={
                    <div className="flex items-center justify-between w-full gap-3">
                        <div className="text-xs text-slate-500">
                            {previewDoc && (
                                <span>
                                    Yükleyen: <strong className="text-slate-700">{previewDoc.uploadedBy || 'Sistem'}</strong>
                                    {' • '}
                                    Tarih: <strong className="text-slate-700"><DateDisplay date={previewDoc.uploadedAt || previewDoc.createdAt} /></strong>
                                    {' • '}
                                    Boyut: <strong className="text-slate-700">{formatFileSize(previewDoc.fileSize)}</strong>
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            {previewBlobUrl && (
                                <Button
                                    variant="secondary"
                                    onClick={() => window.open(previewBlobUrl, '_blank', 'noopener,noreferrer')}
                                    leftIcon={<Eye size={15} />}
                                >
                                    Yeni Sekmede Aç
                                </Button>
                            )}
                            {previewDoc && (
                                <Button
                                    variant="primary"
                                    onClick={() => handleDownload(previewDoc)}
                                    leftIcon={<Download size={15} />}
                                >
                                    Bilgisayara İndir
                                </Button>
                            )}
                            <Button variant="secondary" onClick={closePreviewModal}>
                                Kapat
                            </Button>
                        </div>
                    </div>
                }
            >
                {previewLoading ? (
                    <div className="py-16 text-center text-sm text-slate-500">
                        Doküman içeriği hazırlanıyor, lütfen bekleyin...
                    </div>
                ) : previewDoc?.previewType === 'html' ? (
                    <iframe
                        sandbox=""
                        title={previewDoc?.title || 'Doküman Önizleme'}
                        className="w-full h-[70vh] rounded-xl border border-slate-200 bg-white"
                        srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#1e293b;line-height:1.6;font-size:14px;}</style></head><body>${String(previewDoc.html || '')}</body></html>`}
                    />
                ) : previewDoc?.previewType === 'text' ? (
                    <pre className="max-h-[70vh] overflow-y-auto p-6 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap tabular-nums">
                        {previewDoc.text}
                    </pre>
                ) : previewBlobUrl ? (
                    <iframe
                        src={previewBlobUrl}
                        title={previewDoc?.title || 'Doküman Önizleme'}
                        className="w-full h-[70vh] rounded-xl border border-slate-200 bg-slate-50"
                    />
                ) : (
                    <div className="py-12 text-center space-y-3">
                        <FileText className="w-12 h-12 text-slate-400 mx-auto" />
                        <p className="text-sm text-slate-600">
                            Bu dosya biçimi için doğrudan tarayıcı önizlemesi kullanılamıyor. Dosyayı indirerek görüntüleyebilirsiniz.
                        </p>
                    </div>
                )}
            </Modal>

            {/* Doküman Yükleme Modalı */}
            <Modal
                isOpen={showUploadModal}
                onClose={() => {
                    setShowUploadModal(false);
                    setPendingDocFile(null);
                    setPendingDocTitle('');
                }}
                title="Bilgi Bankası Dokümanı Yükle"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button
                            variant="secondary"
                            onClick={() => {
                                setShowUploadModal(false);
                                setPendingDocFile(null);
                                setPendingDocTitle('');
                            }}
                        >
                            İptal
                        </Button>
                        <Button
                            variant="primary"
                            disabled={!pendingDocFile || loading}
                            isLoading={loading}
                            onClick={handleConfirmUpload}
                        >
                            Yükle ve Kaydet
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <FormInput
                        label="Doküman Başlığı (Opsiyonel)"
                        placeholder="Boş bırakılırsa dosya adı kullanılır..."
                        value={pendingDocTitle}
                        onChange={(e) => setPendingDocTitle(e.target.value)}
                    />
                    <FileUpload
                        multiple={false}
                        maxSizeMB={50}
                        label="Doküman Dosyası *"
                        description="Rehber, metodoloji veya şablon dosyasını buraya bırakın ya da tıklayarak seçin"
                        onFileSelect={(files) => setPendingDocFile(files?.[0] || null)}
                    />
                </div>
            </Modal>

            {/* Merkezi Silme Onay Modalı */}
            <ConfirmModal
                isOpen={!!confirmDeleteDoc}
                onClose={() => setConfirmDeleteDoc(null)}
                onConfirm={handleDelete}
                title="Dokümanı Sil"
                message={`"${confirmDeleteDoc?.name || confirmDeleteDoc?.title}" dokümanını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`}
                confirmText="Evet, Sil"
                cancelText="Vazgeç"
                variant="danger"
            />
        </div>
    );
}
