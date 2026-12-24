'use client';


import OverflowTooltip from '@/components/ui/OverflowTooltip';
import { useMemo, useState, useEffect } from 'react';
import { Trash2, AlertTriangle, FileText, AlertCircle, Calendar, RefreshCw, ChevronDown } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import StructuredText from '@/components/ui/StructuredText';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { formatDateTime } from '@/lib/audit-utils';
import { useAuth } from '@/context/AuthContext';
import ConfirmModal from '@/components/ConfirmModal';
import LoadingState from '@/components/ui/LoadingState';
import CodeBadge from '@/components/ui/CodeBadge';
import Tooltip from '@/components/ui/Tooltip';
import Button from '@/components/ui/Button';
import TableActions from '@/components/ui/TableActions';
import DataTable, { Column } from '@/components/ui/DataTable';
import StatCard from '@/components/ui/StatCard';
import { getUserErrorMessage } from '@/lib/error-utils';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';

interface DeletedItems {
    audits: any[];
    findings: any[];
    documents: any[];
    ethics: any[];
    plans: any[];
}

type TabType = 'all' | 'audits' | 'findings' | 'documents' | 'ethics' | 'plans';

function TrashPageContent() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);

    // Data States
    const [deletedItems, setDeletedItems] = useState<DeletedItems>({
        audits: [],
        findings: [],
        documents: [],
        ethics: [],
        plans: []
    });

    // UI States
    const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);

    // Filters
    const [showViewModal, setShowViewModal] = useState(false);
    const [selectedItem, setSelectedItem] = useState<any>(null);
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; id: string; type: TabType }>({ isOpen: false, id: '', type: 'all' });
    const [confirmRestore, setConfirmRestore] = useState<{ isOpen: boolean; id: string; type: TabType }>({ isOpen: false, id: '', type: 'all' });

    const [isClient, setIsClient] = useState(false);

    useEffect(() => {
        setIsClient(true);
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [audits, findings] = await Promise.all([
                auditApi.getDeletedAudits().catch(() => []),
                auditApi.getDeletedFindings().catch(() => []),
            ]);

            setDeletedItems({
                audits: audits?.items || (Array.isArray(audits) ? audits : []),
                findings: findings?.items || (Array.isArray(findings) ? findings : []),
                plans: [],
                ethics: [],
                documents: []
            });
        } catch (error) {
            console.error('Geri dönüşüm kutusu yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Silinen kayıtlar yüklenirken hata oluştu'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleRestore = (id: string, type: TabType) => {
        setConfirmRestore({ isOpen: true, id, type });
    };

    const confirmRestoreAction = async () => {
        const { id, type } = confirmRestore;
        if (type === 'all' || !id) return;
        try {
            // Genel geri yükleme endpoint'i veya spesifik eşleştirme varsayılıyor
            switch (type) {
                case 'audits': await auditApi.restoreAudit(id); break;
                case 'findings': await auditApi.restoreFinding(id); break;
                case 'documents': await auditApi.restoreDocument(id); break;
                case 'ethics': await auditApi.restoreEthics(id); break;
                case 'plans': await auditApi.restorePlan(id); break;
                default: throw new Error(`Bilinmeyen geri yükleme türü: ${type}`);
            }

            setDeletedItems(prev => ({
                ...prev,
                [type]: prev[type].filter(i => i.id !== id)
            }));
            showToast('Öğe başarıyla geri yüklendi', 'success');
        } catch (error) {
            console.error('Geri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Geri yükleme başarısız'), 'error');
        } finally {
            setConfirmRestore({ isOpen: false, id: '', type: 'all' });
            setShowViewModal(false);
        }
    };

    const handlePermanentDelete = async (id: string, type: TabType) => {
        setConfirmDelete({ isOpen: true, id, type });
    };

    const confirmPermanentDelete = async () => {
        const { id, type } = confirmDelete;
        if (type === 'all' || !id) return;

        try {
            // Genel kalıcı silme endpoint'i veya spesifik eşleştirme varsayılıyor
            switch (type) {
                case 'audits': await auditApi.permanentDeleteAudit(id); break;
                case 'findings': await auditApi.permanentDeleteFinding(id); break;
                case 'documents': await auditApi.permanentDeleteDocument(id); break;
                case 'ethics': await auditApi.permanentDeleteEthics(id); break;
                case 'plans': await auditApi.permanentDeletePlan(id); break;
                default: throw new Error(`Bilinmeyen kalıcı silme türü: ${type}`);
            }

            setDeletedItems(prev => ({
                ...prev,
                [type]: prev[type].filter(i => i.id !== id)
            }));
            showToast('Öğe kalıcı olarak silindi', 'success');
        } catch (error) {
            console.error('Kalıcı silme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kalıcı silme başarısız'), 'error');
        } finally {
            setConfirmDelete({ isOpen: false, id: '', type: 'all' });
        }
    };

    const handleEmptyTrash = async () => {
        try {
            await auditApi.emptyTrash();
            setDeletedItems({
                audits: [],
                findings: [],
                documents: [],
                ethics: [],
                plans: []
            });
            setShowEmptyConfirm(false);
            showToast('Tüm kayıtlar kalıcı olarak silindi', 'success');
        } catch (error) {
            console.error('Geri dönüşüm kutusu boşaltma hatası:', error);
            showToast(getUserErrorMessage(error, 'İşlem başarısız oldu'), 'error');
        }
    };

    const silinenler = useMemo(() => [
        ...deletedItems.audits.map(i => ({ ...i, sourceType: 'audits', typeLabel: 'Denetim' })),
        ...deletedItems.findings.map(i => ({ ...i, sourceType: 'findings', typeLabel: 'Bulgu' })),
        ...deletedItems.documents.map(i => ({ ...i, sourceType: 'documents', typeLabel: 'Doküman' })),
        ...deletedItems.ethics.map(i => ({ ...i, sourceType: 'ethics', typeLabel: 'Etik' })),
        ...deletedItems.plans.map(i => ({ ...i, sourceType: 'plans', typeLabel: 'Plan' })),
    ], [deletedItems]);
    const liste = useListe(silinenler as any[], {
        ara: { kayitNo: k => k.code || k.auditCode, baslik: k => k.title, aciklama: k => k.description },
        suzgec: { kayitTuru: { deger: k => k.sourceType, secenekler: secenekler({ audits: 'Denetim', findings: 'Bulgu', documents: 'Doküman', ethics: 'Etik Bildirimi', plans: 'Plan' }) }, durum: { deger: k => k.status } },
        tarih: { alan: 'silinmeTarihi', deger: k => k.deletedAt },
        yenile: () => loadData(),
    });

    const tekTur = liste.suzgec.kayitTuru.length === 1 ? liste.suzgec.kayitTuru[0] : null;

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="flex justify-center p-12">
                    <LoadingState message="Silinen öğeler yükleniyor..." />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-2">
                <StatCard
                    title="Toplam Silinen"
                    value={silinenler.length}
                    tone="neutral"
                    icon={<Trash2 size={20} />}
                    {...liste.kart('kayitTuru', [])}
                />
                <StatCard
                    title="Silinen Denetim"
                    value={deletedItems.audits.length}
                    tone="neutral"
                    icon={<FileText size={20} />}
                    {...liste.kart('kayitTuru', ['audits'])}
                />
                <StatCard
                    title="Silinen Bulgu"
                    value={deletedItems.findings.length}
                    tone="neutral"
                    icon={<AlertTriangle size={20} />}
                    {...liste.kart('kayitTuru', ['findings'])}
                />
                <StatCard
                    title="Silinen Etik"
                    value={deletedItems.ethics.length}
                    tone="neutral"
                    icon={<AlertCircle size={20} />}
                    {...liste.kart('kayitTuru', ['ethics'])}
                />
                <StatCard
                    title="Silinen Plan"
                    value={deletedItems.plans.length}
                    tone="neutral"
                    icon={<Calendar size={20} />}
                    {...liste.kart('kayitTuru', ['plans'])}
                />
            </div>

            {/* Standardized Toolbar */}
            <PageToolbar
                cubuk={liste.cubuk}
                rightActions={
                    <div className="flex items-center gap-3">
                        <Button
                            variant="secondary"
                            onClick={() => setShowEmptyConfirm(true)}
                            className="text-red-600 hover:bg-red-50 border-red-200 gap-2 shadow-sm"
                            disabled={loading || silinenler.length === 0}
                            leftIcon={<Trash2 size={18} />}
                        >
                            Tümünü Temizle
                        </Button>
                    </div>
                }
            />

            <DataTable
                data={liste.satirlar}
                sortColumn="deletedAt"
                sortDirection="desc"
                rowKey={(item) => item.id + '-' + item.sourceType}
                columns={([
                    {
                        key: 'title',
                        header: 'Silinen Kayıt Adı',
                        sortable: true,
                        align: 'left',
                        width: '400px',
                        render: (item: any) => (
                            <div className="flex items-center justify-start gap-3">
                                {tekTur !== 'findings' && (item.code || item.auditCode) && (
                                    <div className="shrink-0">
                                        <CodeBadge code={item.code || item.auditCode} size="sm"/>
                                    </div>
                                )}
                                <Tooltip content={item.title}>
                                    <span className="font-medium text-slate-900 group-hover:text-red-700 transition-colors truncate max-w-[400px]">
                                        {item.title}
                                    </span>
                                </Tooltip>
                            </div>
                        )
                    },
                    ...(!tekTur ? [{
                        key: 'typeLabel',
                        header: 'Kayıt Türü',
                        align: 'center' as const,
                        width: '120px',
                        type: 'status'
                    } as Column<any>] : []),
                    ...(tekTur === 'audits' ? [
                        { key: 'type', header: 'Tür', align: 'center' as const, type: 'status' },
                        { key: 'status', header: 'Durum', align: 'center' as const, type: 'status' }
                    ] as Column<any>[] : []),
                    ...(tekTur === 'findings' ? [
                        { key: 'code', header: 'Kod', align: 'center' as const, type: 'code' },
                        { key: 'auditTitle', header: 'İlgili Denetim', align: 'left' as const, render: (item: any) => <div className="cell-subtitle line-clamp-1">{item.audit?.title || '-'}</div> },
                        {
                            key: 'riskLevel',
                            header: 'Risk',
                            align: 'center' as const,
                            type: 'risk'
                        },
                        { key: 'status', header: 'Durum', align: 'center' as const, type: 'status' }
                    ] : []),
                    ...(tekTur === 'documents' ? [
                        { key: 'category', header: 'Kategori', align: 'left' as const, render: (item: any) => <div className="cell-title">{item.category}</div> }
                    ] : []),
                    ...(tekTur === 'ethics' ? [
                        { key: 'category', header: 'Kategori', align: 'left' as const },
                        { key: 'status', header: 'Durum', align: 'center' as const, type: 'status' }
                    ] : []),
                    ...(tekTur === 'plans' ? [
                        { key: 'year', header: 'Yıl', align: 'center' as const, render: (item: any) => <div className="cell-title">{item.year}</div> },
                        { key: 'status', header: 'Durum', align: 'center' as const, type: 'status' }
                    ] : []),
                    {
                        key: 'deletedAt',
                        header: 'Silindiği Tarih',
                        sortable: true,
                        align: 'center',
                        width: '180px',
                        type: 'datetime'
                    },
                    {
                        key: 'deletedBy',
                        header: 'Silen Kişi',
                        align: 'center',
                        width: '180px',
                        type: 'user'
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        align: 'center',
                        width: '120px',
                        render: (item: any) => {
                            return (
                                <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                    <TableActions items={[
                                        { islem: 'incele', onClick: () => { setSelectedItem(item); setShowViewModal(true); } },
                                        { islem: 'geriYukle', onClick: () => handleRestore(item.id, item.sourceType) },
                                        { islem: 'kaliciSil', onClick: () => handlePermanentDelete(item.id, item.sourceType) }
                                    ]} />
                                </div>
                            );
                        }
                    }
                ] as Column<any>[])}
                className="shadow-none border-none"
                paginated
                itemsPerPage={10}
                {...liste.tablo}
            />

            {/* View Modal */}
            {/* View Modal - Using Portal via simple conditional check if document exists or createPortal */}
            <Modal
                isOpen={showViewModal && !!selectedItem}
                onClose={() => setShowViewModal(false)}
                size="lg"
                footer={<ModalFooter onCancel={() => setShowViewModal(false)} />}
                title="Silinen Kayıt Detayı"
                altBaslik={selectedItem?.title}
            >
                {selectedItem && (
                    <div className="space-y-6">
                        <section>
                            <h4 className="text-sm font-semibold text-slate-900 mb-2">Açıklama / İçerik</h4>
                            <div className="bg-slate-50 p-4 rounded-lg border border-slate-100 min-h-[100px]">
                                <StructuredText text={selectedItem.description} emptyText="Açıklama yok." />
                            </div>
                        </section>
                        <div className="grid grid-cols-2 gap-6">
                            <section>
                                <h4 className="text-sm font-semibold text-slate-900 mb-3">Kayıt Bilgileri</h4>
                                <ul className="space-y-3">
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Tür:</span><span className="font-semibold text-slate-900">{selectedItem.typeLabel || selectedItem.sourceType}</span></li>
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Kod:</span><span className="font-semibold text-slate-900">{selectedItem.code || selectedItem.auditCode || '-'}</span></li>
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Durum:</span><span className="text-slate-900">{selectedItem.status || '-'}</span></li>
                                    {selectedItem.riskLevel && <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Risk:</span><span className="font-bold text-slate-900">{selectedItem.riskLevel}</span></li>}
                                    {selectedItem.risk && !selectedItem.riskLevel && <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Risk:</span><span className="font-bold text-slate-900">{selectedItem.risk}</span></li>}
                                    {(selectedItem.audit?.title || selectedItem.auditTitle) && <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Denetim:</span><OverflowTooltip content={selectedItem.audit?.title || selectedItem.auditTitle} className="max-w-[200px] text-right text-slate-900">{selectedItem.audit?.title || selectedItem.auditTitle}</OverflowTooltip></li>}
                                    {selectedItem.period && <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Dönem:</span><span className="text-slate-900">{selectedItem.period}</span></li>}
                                    {selectedItem.category && <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Kategori:</span><span className="text-slate-900">{selectedItem.category}</span></li>}
                                </ul>
                            </section>
                            <section>
                                <h4 className="text-sm font-semibold text-slate-900 mb-3">Silme Bilgileri</h4>
                                <ul className="space-y-3">
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Silindiği Tarih:</span><span className="font-semibold text-slate-900">{formatDateTime(selectedItem.deletedAt)}</span></li>
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Silen Kişi:</span><span className="font-semibold text-slate-900">{selectedItem.deletedBy?.name || 'Sistem'}</span></li>
                                    <li className="flex justify-between text-sm items-center"><span className="text-slate-600 font-medium">Silen Rol:</span><span className="text-sm text-slate-700">{selectedItem.deletedBy?.roles?.map((r: any) => typeof r === 'string' ? r : (r.name || r.code)).join(', ') || '-'}</span></li>
                                </ul>
                            </section>
                        </div>

                        {/* Detailed Content Mapping */}
                        {(selectedItem.impact || selectedItem.recommendation || selectedItem.criteria || selectedItem.scope || selectedItem.objective || selectedItem.condition || selectedItem.cause) && (
                            <section className="space-y-4 pt-4 border-t border-slate-100">
                                <h4 className="text-sm font-semibold text-slate-900 mb-2">Detaylı Bilgiler</h4>
                                <div className="grid grid-cols-1 gap-4">
                                    {selectedItem.condition && (
                                        <div>
                                            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1"><AlertCircle size={16} className="text-primary" /> Durum / Tespit</label>
                                            <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-sm"><StructuredText text={selectedItem.condition} /></div>
                                        </div>
                                    )}
                                    {selectedItem.impact && (
                                        <div>
                                            <label className="text-xs font-semibold text-red-600 flex items-center gap-1 mb-1"><AlertTriangle size={16} /> Etki / Risk</label>
                                            <div className="p-3 bg-red-50 rounded-lg border border-red-100 shadow-sm"><StructuredText text={selectedItem.impact} /></div>
                                        </div>
                                    )}
                                    {selectedItem.cause && (
                                        <div>
                                            <label className="text-xs font-semibold text-amber-600 flex items-center gap-1 mb-1"><AlertCircle size={16} /> Neden</label>
                                            <div className="p-3 bg-amber-50 rounded-lg border border-amber-100 shadow-sm"><StructuredText text={selectedItem.cause} /></div>
                                        </div>
                                    )}
                                    {selectedItem.recommendation && (
                                        <div>
                                            <label className="text-xs font-semibold text-emerald-700 flex items-center gap-1 mb-1"><RefreshCw size={16} /> Öneri</label>
                                            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100 shadow-sm"><StructuredText text={selectedItem.recommendation} /></div>
                                        </div>
                                    )}
                                    {selectedItem.criteria && (
                                        <div>
                                            <label className="text-xs font-semibold text-blue-600 flex items-center gap-1 mb-1"><FileText size={16} /> Kriter</label>
                                            <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 shadow-sm"><StructuredText text={selectedItem.criteria} /></div>
                                        </div>
                                    )}
                                    {selectedItem.objective && (
                                        <div>
                                            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1">Denetim Amacı</label>
                                            <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-sm"><StructuredText text={selectedItem.objective} /></div>
                                        </div>
                                    )}
                                    {selectedItem.scope && (
                                        <div>
                                            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1">Denetim Kapsamı</label>
                                            <div className="p-3 bg-white rounded-lg border border-slate-200 shadow-sm"><StructuredText text={selectedItem.scope} /></div>
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        {/* Raw Data Toggle */}
                        <section className="pt-4 border-t border-slate-100">
                            <details className="group">
                                <summary className="text-2xs font-bold text-slate-400 cursor-pointer hover:text-slate-600 transition-colors list-none flex items-center gap-2">
                                    <ChevronDown size={14} className="group-open:rotate-180 transition-transform" />
                                    Tüm Ham Veri (Sistem Kaydı)
                                </summary>
                                <div className="mt-3">
                                    <pre className="text-2xs p-4 bg-slate-50 text-slate-700 rounded-xl overflow-x-auto max-h-[300px] shadow-inner thin-scrollbar border border-slate-200">
                                        {JSON.stringify(selectedItem, null, 2)}
                                    </pre>
                                </div>
                            </details>
                        </section>
                    </div>
                )}
            </Modal>

            {/* Confirm Modals */}
            <ConfirmModal
                isOpen={confirmDelete.isOpen}
                onClose={() => setConfirmDelete({ isOpen: false, id: '', type: 'all' })}
                onConfirm={confirmPermanentDelete}
                title="Kalıcı Olarak Sil"
                message="Bu öğeyi ve ilgili tüm verileri kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Sil"
                type="danger"
            />

            <ConfirmModal
                isOpen={confirmRestore.isOpen}
                onClose={() => setConfirmRestore({ isOpen: false, id: '', type: 'all' })}
                onConfirm={confirmRestoreAction}
                title="Geri Yükle"
                message="Bu öğeyi geri yüklemek istediğinize emin misiniz? Öğe ilgili listeye tekrar eklenecektir."
                confirmText="Geri Yükle"
                type="success"
            />

            <ConfirmModal
                isOpen={showEmptyConfirm}
                onClose={() => setShowEmptyConfirm(false)}
                onConfirm={handleEmptyTrash}
                title="Silinen Kayıtları Temizle"
                message="Silinen kayıtlardaki tüm öğeleri kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                confirmText="Tümünü Sil"
                type="danger"
            />
        </div >
    );
}


export default function TrashPage() {
    return (
        <TrashPageContent />
    );
}
