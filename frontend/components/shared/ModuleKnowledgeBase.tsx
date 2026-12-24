'use client';

import React, { useState, useEffect } from 'react';
import { LucideIcon, FileText } from 'lucide-react';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import PageToolbar from '@/components/ui/PageToolbar';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { DateDisplay } from '@/components/ui/DateDisplay';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import useUrlTab from '@/hooks/useUrlTab';
import { dosyaBoyutu } from '@/lib/format-utils';
import useListe from '@/hooks/useListe';
import { gunu } from '@/lib/alanlar';

export interface KnowledgeBaseTab {
    id: string;
    label: string;
    icon: LucideIcon;
}

interface ModuleKnowledgeBaseProps {
    tabs: KnowledgeBaseTab[];
    defaultTab?: string;
}

export default function ModuleKnowledgeBase({
    tabs,
    defaultTab,
}: ModuleKnowledgeBaseProps) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();

    const [documents, setDocuments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useUrlTab(tabs.map(t => t.id), defaultTab || tabs[0]?.id || 'MEVZUAT');
    const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<any | null>(null);

    const [previewDoc, setPreviewDoc] = useState<any | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

    const [showUploadModal, setShowUploadModal] = useState(false);
    const [pendingDocFile, setPendingDocFile] = useState<File | null>(null);
    const [pendingDocTitle, setPendingDocTitle] = useState('');

    const canManageDocs = yetkili('DOCUMENT:MANAGE');

    useEffect(() => {
        loadDocuments();
    }, [activeTab]);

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
            const data = await auditApi.getDocuments(activeTab, { page: 1, pageSize: 1000 });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setDocuments(items);
        } catch (error: any) {
            console.error('Doküman yükleme hatası:', error);
            showToast('Dokümanlar yüklenirken hata oluştu: ' + (error?.message || 'Bilinmeyen hata'), 'error');
            setDocuments([]);
        } finally {
            setLoading(false);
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

    const liste = useListe(documents, {
        ara: { dokuman: d => d.name || d.title, yukleyen: d => d.uploadedBy },
        suzgec: { yukleyen: { deger: d => d.uploadedBy || 'Sistem' }, yil: { deger: d => { const t = d.uploadedAt || d.createdAt || d.uploadDate; return t ? gunu(t).slice(0, 4) : null; } } },
        yenile: () => loadDocuments(false),
    });

    return (
        <div className="space-y-6">
            <div className="mb-2">
                <SegmentedTabs
                    tabs={tabs.map((t) => ({ id: t.id, label: t.label, icon: t.icon }))}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
                showAddButton={canManageDocs}
                onAddClick={handleUploadClick}
                addButtonText="Yeni Doküman"
            />

            <DataTable
                data={liste.satirlar}
                rowKey="id"
                loading={loading}
                onRowClick={(doc: any) => handleView(doc)}
                emptyIcon={FileText}
                emptyTitle="Doküman yok"
                paginated={true}
                itemsPerPage={10}
                columns={[
                    {
                        key: 'title',
                        header: 'Doküman Adı',
                        sortable: true,
                        render: (doc: any) => (
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                                    <FileText className="text-slate-500 w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <span className="cell-title">{doc.name || doc.title}</span>
                                    {doc.fileName && doc.fileName !== (doc.name || doc.title) && (
                                        <span className="text-2xs text-slate-400">{doc.fileName}</span>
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
                                        { islem: 'incele', onClick: () => handleView(doc) },
                                        { islem: 'indir', onClick: () => handleDownload(doc) },
                                        ...(canManageDocs
                                            ? [{ islem: 'sil' as const, onClick: () => setConfirmDeleteDoc(doc) }]
                                            : []),
                                    ]}
                                />
                            </div>
                        ),
                    },
                ]}
                {...liste.tablo}
            />

            {/* Doküman Önizleme Modalı */}
            <Modal
                isOpen={Boolean(previewDoc || previewLoading)}
                onClose={closePreviewModal}
                title={previewDoc?.title || previewDoc?.fileName || 'Doküman Önizleme'}
                size="xl"
                footer={
                    <ModalFooter
                        onCancel={closePreviewModal} cancelText="Kapat"
                        submitText={previewDoc ? 'İndir' : undefined} onSubmit={() => previewDoc && handleDownload(previewDoc)}
                        extraLeft={previewDoc && (
                            <p className="text-xs text-slate-500">
                                {previewDoc.uploadedBy || 'Sistem'} • <DateDisplay date={previewDoc.uploadedAt || previewDoc.createdAt} /> • {dosyaBoyutu(previewDoc.fileSize)}
                            </p>
                        )}
                    >
                        {previewBlobUrl && <Button variant="secondary" onClick={() => window.open(previewBlobUrl, '_blank', 'noopener,noreferrer')}>Yeni Sekmede Aç</Button>}
                    </ModalFooter>
                }
            >
                {previewLoading ? (
                    <div className="py-16 text-center text-sm text-slate-500">
                        Doküman içeriği hazırlanıyor, bekleyin...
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
                title="Yeni Doküman"
                size="md"
                footer={<ModalFooter onCancel={() => {
                                setShowUploadModal(false);
                                setPendingDocFile(null);
                                setPendingDocTitle('');
                            }} onSubmit={handleConfirmUpload} submitText="Kaydet" loading={loading} disabled={!pendingDocFile} />}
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
                confirmText="Sil"
                variant="danger"
            />
        </div>
    );
}
