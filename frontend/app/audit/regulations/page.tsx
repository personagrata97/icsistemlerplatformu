'use client';
import React, { useState, useEffect } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import FormInput from '@/components/ui/FormInput';
import DatePicker from '@/components/ui/DatePicker';
import CustomSelect from '@/components/ui/CustomSelect';
import Button from '@/components/ui/Button';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import RefreshButton from '@/components/ui/RefreshButton';
import RequireRole from '@/components/auth/RequireRole';
import StatusBadge from '@/components/ui/StatusBadge';
import { DateDisplay } from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { SearchInput } from '@/components/ui/SearchInput';
import { FileUpload } from '@/components/ui/FileUpload';
import Alert from '@/components/ui/Alert';
import Modal from '@/components/ui/Modal';
import Checkbox from '@/components/ui/Checkbox';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { useRouter } from 'next/navigation';
import {
    FileText, Scale, Plus, Edit3, History, Link, X, Eye, Layers, ShieldAlert,
    Upload, Download, Sliders, CheckCircle2, ShieldCheck
} from 'lucide-react';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function RegulationsPage() {
    return (
        <RequireRole allowedRoles={['AUDIT_MANAGER', 'AUDIT_SUPERVISOR', 'AUDIT_INSPECTOR', 'AUDIT_UNIT', 'MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'BIRIM_KULLANICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <CompanyDocumentManagementPage />
        </RequireRole>
    );
}

function CompanyDocumentManagementPage() {
    const { showToast } = useToast();

    const [documents, setDocuments] = useState<any[]>([]);
    const [expiringDocs, setExpiringDocs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);

    // Modals
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showVersionModal, setShowVersionModal] = useState(false);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedDoc, setSelectedDoc] = useState<any | null>(null);

    // Form States
    const [ad, setAd] = useState('');
    const [tur, setTur] = useState('Yönetmelik');
    const [kod, setKod] = useState('');
    const [versiyon, setVersiyon] = useState('1.0');
    const [yururlukTarihi, setYururlukTarihi] = useState(new Date().toISOString().split('T')[0]);
    const [gozdenGecirmePeriyodu, setGozdenGecirmePeriyodu] = useState(12);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const router = useRouter();

    // Local File Upload & Deterministic Rule-Diff Preview States
    const [docFile, setDocFile] = useState<File | null>(null);
    const [versionFile, setVersionFile] = useState<File | null>(null);
    const [diffPreviewData, setDiffPreviewData] = useState<{
        document: any;
        diffs: any[];
        matchedSections?: string[];
        extractedCharCount?: number;
    } | null>(null);
    const [selectedDiffPaths, setSelectedDiffPaths] = useState<string[]>([]);
    const [applyingDiffs, setApplyingDiffs] = useState(false);

    // Version Update Form
    const [newVersion, setNewVersion] = useState('');
    const [newDurum, setNewDurum] = useState('Yürürlükte');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [docs, expiring] = await Promise.all([
                auditApi.getCompanyDocuments(),
                auditApi.getExpiringCompanyDocuments()
            ]);
            setDocuments(Array.isArray(docs) ? docs : []);
            setExpiringDocs(Array.isArray(expiring) ? expiring : []);
        } catch (error: any) {
            console.error('Failed to load company documents:', error);
            showToast(getUserErrorMessage(error, 'Dokümanlar yüklenirken hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const openDiffPreview = (doc: any, analysis: any) => {
        const diffs = Array.isArray(analysis?.diffs) ? analysis.diffs : [];
        setDiffPreviewData({
            document: doc,
            diffs,
            matchedSections: analysis?.matchedSections || [],
            extractedCharCount: analysis?.extractedCharCount || 0,
        });
        setSelectedDiffPaths(diffs.map((d: any) => d.path));
    };

    const parseDocDiffs = (doc: any) => {
        try {
            if (!doc?.extractedRuleDiff) return [];
            const parsed = typeof doc.extractedRuleDiff === 'string'
                ? JSON.parse(doc.extractedRuleDiff)
                : doc.extractedRuleDiff;
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };

    const handleApplySelectedDiffs = async () => {
        if (!diffPreviewData) return;
        const chosen = diffPreviewData.diffs.filter((d) => selectedDiffPaths.includes(d.path));
        if (chosen.length === 0) {
            showToast('Uygulanacak kural değişikliği seçilmedi.', 'warning');
            return;
        }
        try {
            setApplyingDiffs(true);
            const cfgRes = await auditApi.getGovernanceConfig();
            const nextConfig = JSON.parse(JSON.stringify(cfgRes?.config || cfgRes));

            for (const diff of chosen) {
                if (diff.path === 'workflow.coolingOffAssignmentYears') {
                    nextConfig.workflow.coolingOffAssignmentYears = Number(diff.proposedValue);
                } else if (diff.path === 'workflow.coolingOffConsultingYears') {
                    nextConfig.workflow.coolingOffConsultingYears = Number(diff.proposedValue);
                } else if (diff.path === 'findingPolicy.yearEndBlackout' && diff.proposedValue) {
                    nextConfig.findingPolicy.yearEndBlackoutEnabled = true;
                    nextConfig.findingPolicy.yearEndBlackoutStartDay = Number(diff.proposedValue.yearEndBlackoutStartDay);
                    nextConfig.findingPolicy.yearEndBlackoutStartMonth = Number(diff.proposedValue.yearEndBlackoutStartMonth);
                    nextConfig.findingPolicy.yearEndBlackoutEndDay = Number(diff.proposedValue.yearEndBlackoutEndDay);
                    nextConfig.findingPolicy.yearEndBlackoutEndMonth = Number(diff.proposedValue.yearEndBlackoutEndMonth);
                } else if (diff.path === 'identity.fontFamily') {
                    nextConfig.identity.fontFamily = diff.proposedValue;
                } else if (diff.path === 'identity.bodyFontSizePt') {
                    nextConfig.identity.bodyFontSizePt = Number(diff.proposedValue);
                } else if (diff.path === 'samplingAndRisk.externalQualityReviewYears') {
                    nextConfig.samplingAndRisk.externalQualityReviewYears = Number(diff.proposedValue);
                } else if (diff.path === 'samplingAndRisk.internalQualityReviewYears') {
                    nextConfig.samplingAndRisk.internalQualityReviewYears = Number(diff.proposedValue);
                } else if (diff.path === 'samplingAndRisk.annualCpeTargetHours') {
                    nextConfig.samplingAndRisk.annualCpeTargetHours = Number(diff.proposedValue);
                } else if (diff.path === 'findingPolicy.unitResponseDeadlineDays') {
                    nextConfig.findingPolicy.unitResponseDeadlineDays = Number(diff.proposedValue);
                } else if (diff.path === 'findingPolicy.branchBonusDays') {
                    nextConfig.findingPolicy.branchBonusDays = Number(diff.proposedValue);
                } else if (diff.path === 'reportTypes.newPrefixes' && Array.isArray(diff.proposedValue)) {
                    for (const pfx of diff.proposedValue) {
                        const exists = nextConfig.reportTypes.some((rt: any) => rt.prefix === pfx);
                        if (!exists) {
                            nextConfig.reportTypes.push({
                                key: `DOC_${pfx}`,
                                prefix: pfx,
                                label: `${pfx} Raporu`,
                                shortLabel: pfx,
                                numberFormat: '{PREFIX}-{YEAR}-{SEQ:2}',
                            });
                        }
                    }
                }
            }

            await auditApi.saveGovernanceConfig({
                config: nextConfig,
                title: `Mevzuat Uyarlaması: ${diffPreviewData.document?.kod || 'Doküman'} v${diffPreviewData.document?.versiyon || '1.0'}`,
                changeSummary: chosen.map((c: any) => `${c.label}: ${c.currentValue} -> ${typeof c.proposedValue === 'object' ? JSON.stringify(c.proposedValue) : c.proposedValue}`).join(' | '),
                sourceDocumentId: diffPreviewData.document?.id,
                publish: true,
            });
            showToast(`${chosen.length} parametre güncellemesi canlı yönetişim kurallarına uygulandı.`, 'success');
            setDiffPreviewData(null);
        } catch (err: any) {
            showToast(err?.message || 'Kural değişiklikleri uygulanamadı.', 'error');
        } finally {
            setApplyingDiffs(false);
        }
    };

    const handleCreateDocument = async () => {
        if (!ad.trim() || !kod.trim()) {
            showToast('Lütfen doküman adı ve kodunu giriniz.', 'warning');
            return;
        }

        setIsSubmitting(true);
        try {
            if (docFile) {
                const fd = new FormData();
                fd.append('file', docFile);
                fd.append('ad', ad.trim());
                fd.append('tur', tur);
                fd.append('kod', kod.trim().toUpperCase());
                fd.append('versiyon', versiyon);
                fd.append('yururlukTarihi', yururlukTarihi);
                fd.append('gozdenGecirmePeriyodu', String(Number(gozdenGecirmePeriyodu) || 12));

                const res = await auditApi.uploadCompanyDocument(fd);
                showToast('Doküman sunucuya yüklendi ve çevrimdışı kural analizi tamamlandı.', 'success');
                setShowCreateModal(false);
                resetCreateForm();
                await loadData();
                if (res?.analysis?.diffs?.length > 0) {
                    openDiffPreview(res.document, res.analysis);
                }
            } else {
                await auditApi.createCompanyDocument({
                    ad: ad.trim(),
                    tur,
                    kod: kod.trim().toUpperCase(),
                    versiyon,
                    yururlukTarihi,
                    gozdenGecirmePeriyodu: Number(gozdenGecirmePeriyodu)
                });
                showToast('Şirket dokümanı / mevzuat kaydı oluşturuldu.', 'success');
                setShowCreateModal(false);
                resetCreateForm();
                loadData();
            }
        } catch (error: any) {
            showToast(error.message || 'Doküman oluşturulamadı.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateVersion = async () => {
        if (!selectedDoc || !newVersion.trim()) {
            showToast('Lütfen yeni versiyon numarasını giriniz.', 'warning');
            return;
        }

        setIsSubmitting(true);
        try {
            if (versionFile) {
                const fd = new FormData();
                fd.append('file', versionFile);
                fd.append('versiyon', newVersion.trim());
                fd.append('durum', newDurum);

                const res = await auditApi.uploadCompanyDocumentVersion(selectedDoc.id, fd);
                showToast('Yeni doküman dosyası yüklendi ve kural farklılıkları analiz edildi.', 'success');
                setShowVersionModal(false);
                setSelectedDoc(null);
                setNewVersion('');
                setVersionFile(null);
                await loadData();
                if (res?.analysis?.diffs?.length > 0) {
                    openDiffPreview(res.document, res.analysis);
                }
            } else {
                await auditApi.updateCompanyDocumentVersion(selectedDoc.id, {
                    versiyon: newVersion.trim(),
                    durum: newDurum,
                    sonGozdenGecirmeTarihi: new Date().toISOString()
                });

                showToast('Doküman versiyonu ve gözden geçirme tarihi güncellendi.', 'success');
                setShowVersionModal(false);
                setSelectedDoc(null);
                setNewVersion('');
                loadData();
            }
        } catch (error: any) {
            showToast(error.message || 'Versiyon güncellenemedi.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetCreateForm = () => {
        setAd('');
        setTur('Yönetmelik');
        setKod('');
        setVersiyon('1.0');
        setYururlukTarihi(new Date().toISOString().split('T')[0]);
        setGozdenGecirmePeriyodu(12);
        setDocFile(null);
    };

    const clearFilters = () => {
        setSearchTerm('');
        setSelectedTypes([]);
        setSelectedStatuses([]);
    };

    // Filtering logic
    const filteredDocuments = documents.filter(doc => {
        const matchesSearch = !searchTerm ||
            doc.ad.toLowerCase().includes(searchTerm.toLowerCase()) ||
            doc.kod.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesType = selectedTypes.length === 0 || selectedTypes.includes(doc.tur);
        const matchesStatus = selectedStatuses.length === 0 || selectedStatuses.includes(doc.durum);
        return matchesSearch && matchesType && matchesStatus;
    });

    const columns = [
        {
            key: 'kod',
            header: 'Doküman Kodu ve Adı',
            sortable: true,
            render: (row: any) => {
                const diffs = parseDocDiffs(row);
                return (
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                            {row.kod}
                        </span>
                        <span className="font-semibold text-sm text-slate-800 hover:text-teal-700 cursor-pointer" onClick={() => { setSelectedDoc(row); setShowDetailModal(true); }}>
                            {row.ad}
                        </span>
                        {diffs.length > 0 && (
                            <button
                                onClick={() => openDiffPreview(row, { diffs })}
                                className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                            >
                                Kural Farkı İncele ({diffs.length})
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span>Yürürlük: <DateDisplay date={row.yururlukTarihi} /></span>
                        <span>•</span>
                        <span>Periyot: {row.gozdenGecirmePeriyodu || 12} Ay</span>
                        {row.originalFileName && (
                            <>
                                <span>•</span>
                                <span className="text-slate-600 font-medium">{row.originalFileName}</span>
                            </>
                        )}
                        {row.sha256Hash && (
                            <>
                                <span>•</span>
                                <span className="font-mono text-[10px] text-slate-500">SHA256: {String(row.sha256Hash).slice(0, 10)}</span>
                            </>
                        )}
                    </div>
                </div>
                );
            }
        },
        {
            key: 'tur',
            header: 'Tür',
            sortable: true,
            render: (row: any) => (
                <StatusBadge value={row.tur} type="status" />
            )
        },
        {
            key: 'versiyon',
            header: 'Versiyon',
            sortable: true,
            render: (row: any) => (
                <div className="flex items-center gap-1.5 tabular-nums text-xs font-bold text-slate-700">
                    <Layers size={14} className="text-slate-400" />
                    v{row.versiyon}
                </div>
            )
        },
        {
            key: 'durum',
            header: 'Durum',
            sortable: true,
            render: (row: any) => (
                <StatusBadge value={row.durum} type="status" />
            )
        },
        {
            key: 'references',
            header: 'Denetim Atıfları',
            sortable: true,
            render: (row: any) => (
                <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
                    <Link size={14} className="text-blue-500" />
                    <span>{row.references?.length || 0} Atıf</span>
                </div>
            )
        },
        {
            key: 'actions',
            header: 'İşlemler',
            sortable: false,
            render: (row: any) => (
                <div className="flex flex-wrap items-center gap-1.5">
                    {row.storedFilePath && (
                        <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Download size={12} />}
                            onClick={() => auditApi.downloadCompanyDocument(row.id, row.originalFileName || row.kod)}
                        >
                            İndir
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Edit3 size={12} />}
                        onClick={() => {
                            setSelectedDoc(row);
                            setNewVersion(row.versiyon);
                            setNewDurum(row.durum);
                            setVersionFile(null);
                            setShowVersionModal(true);
                        }}
                    >
                        Versiyon Güncelle
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<Eye size={12} />}
                        onClick={() => {
                            setSelectedDoc(row);
                            setShowDetailModal(true);
                        }}
                    >
                        Detay
                    </Button>
                </div>
            )
        }
    ];

    const isFiltered = searchTerm !== '' || selectedTypes.length > 0 || selectedStatuses.length > 0;

    return (
        <div className="space-y-6 pb-12">
            <PageHeader
                title="Şirket İçi Mevzuat ve Doküman Takibi"
                subtitle="Denetimlerde atıf yapılan yönetmelik, prosedür, talimat ve iç mevzuat dokümanlarının versiyon ve kural uyarlama yönetimi."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" onClick={() => router.push('/settings?tab=governance')} leftIcon={<Sliders size={16} />}>
                            Yönetişim Parametreleri
                        </Button>
                        <Button variant="primary" onClick={() => setShowCreateModal(true)} leftIcon={<Plus size={16} />}>
                            Yeni Doküman / Mevzuat Ekle
                        </Button>
                    </div>
                }
            />

            {/* Expiring Documents Warning Banner */}
            {expiringDocs.length > 0 && (
                <Alert
                    variant="warning"
                    title={`Gözden Geçirme Tarihi Yaklaşan / Dolan Şirket Dokümanları (${expiringDocs.length})`}
                    description={
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2">
                            {expiringDocs.map((doc: any) => (
                                <div key={doc.id} className="p-3 bg-white rounded-lg border border-slate-200 shadow-xs flex justify-between items-start">
                                    <div>
                                        <span className="tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                                            {doc.kod}
                                        </span>
                                        <h5 className="font-bold text-xs text-slate-800 mt-1">{doc.ad}</h5>
                                        <p className="text-[11px] text-slate-600 mt-0.5">
                                            Periyot: {doc.gozdenGecirmePeriyodu} Ay • v{doc.versiyon}
                                        </p>
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setSelectedDoc(doc);
                                            setNewVersion(doc.versiyon);
                                            setNewDurum(doc.durum);
                                            setShowVersionModal(true);
                                        }}
                                    >
                                        İncele
                                    </Button>
                                </div>
                            ))}
                        </div>
                    }
                />
            )}

            {/* Filters Toolbar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
                    <div className="w-full md:w-72">
                        <SearchInput
                            value={searchTerm}
                            onChange={(e: any) => setSearchTerm(typeof e === 'string' ? e : e.target.value)}
                            placeholder="Doküman adı veya kod arayınız..."
                        />
                    </div>
                    <DataFilterPanel
                        data={documents}
                        label="Filtrele"
                        onClear={clearFilters}
                        fields={[
                            {
                                id: 'tur',
                                label: 'Doküman Türü',
                                accessor: (d: any) => d.tur || d.type || '',
                                value: selectedTypes,
                                onChange: setSelectedTypes,
                                baseOptions: [
                                    { value: 'Yönetmelik', label: 'Yönetmelik' },
                                    { value: 'Prosedür', label: 'Prosedür' },
                                    { value: 'Talimat', label: 'Talimat' },
                                    { value: 'Politika', label: 'Politika' },
                                    { value: 'Form', label: 'Form' },
                                ],
                            },
                            {
                                id: 'durum',
                                label: 'Doküman Durumu',
                                accessor: (d: any) => d.durum || d.status || '',
                                value: selectedStatuses,
                                onChange: setSelectedStatuses,
                                baseOptions: [
                                    { value: 'Yürürlükte', label: 'Yürürlükte' },
                                    { value: 'Revizyonda', label: 'Revizyonda' },
                                    { value: 'Yürürlükten Kalktı', label: 'Yürürlükten Kalktı' },
                                ],
                            },
                        ]}
                    />
                    {isFiltered && (
                        <Button variant="ghost" size="sm" onClick={clearFilters} className="text-slate-500 hover:text-slate-700">
                            Filtreyi Temizle
                        </Button>
                    )}
                </div>
                <RefreshButton onClick={loadData} loading={loading} />
            </div>

            {/* Table or EmptyState */}
            {filteredDocuments.length === 0 && !loading ? (
                <EmptyState
                    icon={FileText}
                    title="Şirket Dokümanı Bulunamadı"
                    description={isFiltered ? 'Arama kriterlerinize uygun şirket dokümanı bulunamadı. Filtreleri temizleyebilirsiniz.' : 'Sistemde henüz kayıtlı şirket içi mevzuat dokümanı bulunmuyor.'}
                    action={{
                        label: isFiltered ? 'Filtreleri Temizle' : 'Yeni Doküman Ekle',
                        onClick: isFiltered ? clearFilters : () => setShowCreateModal(true)
                    }}
                />
            ) : (
                <DataTable
                    data={filteredDocuments}
                    columns={columns}
                    loading={loading}
                    rowKey="id"
                    searchTerm={searchTerm}
                    hasActiveFilters={Boolean(searchTerm.trim() || selectedTypes.length > 0 || selectedStatuses.length > 0)}
                    onClearFilters={clearFilters}
                />
            )}

            {/* Create Document Modal */}
            <Modal
                isOpen={showCreateModal}
                onClose={() => setShowCreateModal(false)}
                title="Yeni Şirket Dokümanı ve Mevzuat Kaydı"
                size="lg"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleCreateDocument} disabled={isSubmitting}>
                            {isSubmitting ? 'Kaydediliyor...' : 'Dokümanı Kaydet'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Doküman Kod / Referans *
                            </label>
                            <FormInput
                                type="text"
                                value={kod}
                                onChange={e => setKod(e.target.value)}
                                placeholder="Örn: YNT-TFS-001"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Doküman Türü *
                            </label>
                            <CustomSelect
                                value={tur}
                                onChange={val => setTur(val as string)}
                                options={[
                                    { value: 'Yönetmelik', label: 'Yönetmelik' },
                                    { value: 'Prosedür', label: 'Prosedür' },
                                    { value: 'Talimat', label: 'Talimat' },
                                    { value: 'Politika', label: 'Politika' },
                                    { value: 'Form', label: 'Form' }
                                ]}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Doküman Adı *
                        </label>
                        <FormInput
                            type="text"
                            value={ad}
                            onChange={e => setAd(e.target.value)}
                            placeholder="Örn: Tasarruf Finansman Sözleşme ve Tahsisat Yönetmeliği"
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Başlangıç Versiyonu
                            </label>
                            <FormInput
                                type="text"
                                value={versiyon}
                                onChange={e => setVersiyon(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Yürürlük Tarihi *
                            </label>
                            <DatePicker
                                value={yururlukTarihi}
                                onChange={(date) => setYururlukTarihi(date)}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Periyot (Ay)
                            </label>
                            <FormInput
                                type="number"
                                min={1}
                                value={gozdenGecirmePeriyodu}
                                onChange={e => setGozdenGecirmePeriyodu(Number(e.target.value))}
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <FileUpload
                            multiple={false}
                            accept=".docx,.pdf,.txt,.md"
                            maxSizeMB={50}
                            label="Prosedür / Yönetmelik Dosyası Yükle (.docx, .pdf, .txt)"
                            description="Mevzuat veya prosedür dosyasını buraya bırakın ya da tıklayarak seçin"
                            onFileSelect={(files) => setDocFile(files?.[0] || null)}
                        />
                        <p className="text-[11px] text-slate-500">
                            Dosya seçildiğinde yerel sunucuya SHA-256 doğrulamalı kaydedilir ve kural parametrelerindeki değişiklikler çevrimdışı olarak taranır.
                        </p>
                    </div>
                </div>
            </Modal>

            {/* Version Update Modal */}
            <Modal
                isOpen={Boolean(showVersionModal && selectedDoc)}
                onClose={() => setShowVersionModal(false)}
                title={selectedDoc ? `Versiyon ve Durum Güncelle: ${selectedDoc.kod}` : 'Versiyon ve Durum Güncelle'}
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowVersionModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleUpdateVersion} disabled={isSubmitting}>
                            {isSubmitting ? 'Güncelleniyor...' : 'Versiyonu Güncelle'}
                        </Button>
                    </div>
                }
            >
                {selectedDoc && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Yeni Versiyon Numarası *
                            </label>
                            <FormInput
                                type="text"
                                value={newVersion}
                                onChange={e => setNewVersion(e.target.value)}
                                placeholder="Örn: 2.0"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                Doküman Durumu *
                            </label>
                            <CustomSelect
                                value={newDurum}
                                onChange={val => setNewDurum(val as string)}
                                options={[
                                    { value: 'Yürürlükte', label: 'Yürürlükte' },
                                    { value: 'Revizyonda', label: 'Revizyonda' },
                                    { value: 'Yürürlükten Kalktı', label: 'Yürürlükten Kalktı' }
                                ]}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <FileUpload
                                multiple={false}
                                accept=".docx,.pdf,.txt,.md"
                                maxSizeMB={50}
                                label="Güncel Prosedür Dosyası (Opsiyonel)"
                                description="Yeni versiyon dosyasını buraya bırakın veya tıklayarak seçin"
                                onFileSelect={(files) => setVersionFile(files?.[0] || null)}
                            />
                            <p className="text-[11px] text-slate-500">
                                Yeni dosya yüklendiğinde mevcut yönetişim parametreleriyle kural karşılaştırması yapılır.
                            </p>
                        </div>

                        <Alert
                            variant="info"
                            title="Gözden Geçirme Tarihi"
                            description="Bu işlem son gözden geçirme tarihini bugüne günceller ve bir sonraki periyodik inceleme uyarısını sıfırlar."
                        />
                    </div>
                )}
            </Modal>

            {/* Document Detail & References Modal */}
            <Modal
                isOpen={Boolean(showDetailModal && selectedDoc)}
                onClose={() => setShowDetailModal(false)}
                title={selectedDoc ? `${selectedDoc.kod} — ${selectedDoc.ad}` : 'Doküman Detayı'}
                size="xl"
                footer={
                    <div className="flex justify-end w-full">
                        <Button variant="secondary" onClick={() => setShowDetailModal(false)}>
                            Kapat
                        </Button>
                    </div>
                }
            >
                {selectedDoc && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-xs">
                            <div><strong>Tür:</strong> <StatusBadge value={selectedDoc.tur} type="status" /></div>
                            <div><strong>Versiyon:</strong> v{selectedDoc.versiyon}</div>
                            <div><strong>Durum:</strong> <StatusBadge value={selectedDoc.durum} type="status" /></div>
                            <div><strong>Yürürlük Tarihi:</strong> <DateDisplay date={selectedDoc.yururlukTarihi} /></div>
                            <div><strong>Son Gözden Geçirme:</strong> {selectedDoc.sonGozdenGecirmeTarihi ? <DateDisplay date={selectedDoc.sonGozdenGecirmeTarihi} /> : 'Yapılmadı'}</div>
                            <div><strong>İnceleme Periyodu:</strong> {selectedDoc.gozdenGecirmePeriyodu || 12} Ay</div>
                        </div>

                        <div className="space-y-2">
                            <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5">
                                <Link size={14} className="text-blue-600" />
                                Atıf Yapılan Denetim Bulguları ve Prosedürleri ({selectedDoc.references?.length || 0})
                            </h4>
                            {selectedDoc.references?.length === 0 ? (
                                <EmptyState
                                    icon={FileText}
                                    title="Atıf Yapılmamış"
                                    description="Bu dokümana henüz herhangi bir bulgudan atıf yapılmamıştır."
                                />
                            ) : (
                                <div className="space-y-2 max-h-48 overflow-y-auto">
                                    {selectedDoc.references?.map((ref: any) => (
                                        <div key={ref.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-center">
                                            <div>
                                                <span className="font-bold text-slate-800">{ref.kaynakTuru} #{ref.kaynakId}</span>
                                                {ref.aciklama && <p className="text-slate-600 italic">{ref.aciklama}</p>}
                                            </div>
                                            <DateDisplay date={ref.createdAt} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Offline Rule Diff Preview & Apply Modal */}
            <Modal
                isOpen={!!diffPreviewData}
                onClose={() => setDiffPreviewData(null)}
                title={diffPreviewData ? `Çevrimdışı Mevzuat Kural Analizi: ${diffPreviewData.document?.kod || ''}` : 'Kural Analizi'}
                size="xl"
                footer={
                    <div className="flex justify-between items-center w-full">
                        <Button
                            variant="secondary"
                            leftIcon={<Sliders size={14} />}
                            onClick={() => {
                                setDiffPreviewData(null);
                                router.push('/settings?tab=governance');
                            }}
                        >
                            Yönetişim Ekranında Düzenle
                        </Button>
                        <div className="flex gap-2">
                            <Button variant="secondary" onClick={() => setDiffPreviewData(null)}>
                                Kapat
                            </Button>
                            {diffPreviewData?.diffs && diffPreviewData.diffs.length > 0 && (
                                <Button
                                    variant="primary"
                                    leftIcon={<CheckCircle2 size={15} />}
                                    disabled={applyingDiffs || selectedDiffPaths.length === 0}
                                    onClick={handleApplySelectedDiffs}
                                >
                                    {applyingDiffs ? 'Uygulanıyor...' : `Seçili ${selectedDiffPaths.length} Değişikliği Yayınla`}
                                </Button>
                            )}
                        </div>
                    </div>
                }
            >
                {diffPreviewData && (
                    <div className="space-y-4">
                        <Alert
                            variant="info"
                            title="Kurum İçi Çevrimdışı Kural Eşleştirme Raporu"
                            description="Yüklenen prosedür metni yerel sunucu belleğinde deterministik kurallarla tarandı. Onayladığınız değişiklikler IT müdahalesi olmadan yeni yönetişim versiyonu olarak yayınlanır."
                        />

                        {diffPreviewData.diffs.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                                Doküman içerisinde mevcut sistem parametrelerinden farklılaşan kural önerisi bulunamadı. Diğer parametreleri Yönetişim Parametreleri ekranından güncelleyebilirsiniz.
                            </div>
                        ) : (
                            <div className="space-y-2.5 max-h-96 overflow-y-auto px-1.5 py-1 -mx-1.5">
                                {diffPreviewData.diffs.map((diff: any) => {
                                    const checked = selectedDiffPaths.includes(diff.path);
                                    return (
                                        <label
                                            key={diff.path}
                                            className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                                checked ? 'bg-primary/5 border-primary/40' : 'bg-white border-slate-200 hover:bg-slate-50'
                                            }`}
                                        >
                                            <Checkbox
                                                checked={checked}
                                                onChange={(isChecked) => {
                                                    if (isChecked) {
                                                        setSelectedDiffPaths((prev) => [...prev, diff.path]);
                                                    } else {
                                                        setSelectedDiffPaths((prev) => prev.filter((p) => p !== diff.path));
                                                    }
                                                }}
                                            />
                                            <div className="flex-1 space-y-1 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-bold text-slate-800">{diff.label}</span>
                                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">{diff.section}</span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <span className="text-slate-500">Mevcut: <strong className="text-slate-700">{typeof diff.currentValue === 'object' ? JSON.stringify(diff.currentValue) : String(diff.currentValue)}</strong></span>
                                                    <span className="text-slate-400">→</span>
                                                    <span className="text-emerald-700">Önerilen: <strong>{typeof diff.proposedValue === 'object' ? JSON.stringify(diff.proposedValue) : String(diff.proposedValue)}</strong></span>
                                                </div>
                                                {diff.evidenceSnippet && (
                                                    <p className="text-[11px] text-slate-500 italic bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                                                        Dokümandan Alıntı: &ldquo;{diff.evidenceSnippet}&rdquo;
                                                    </p>
                                                )}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
}
