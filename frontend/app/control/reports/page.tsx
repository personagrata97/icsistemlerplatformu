'use client';
import { formatDate } from '@/lib/format-utils';
import UnitBadge from '@/components/ui/UnitBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';
import React, { useState, useEffect, useCallback } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import ConfirmModal from '@/components/ConfirmModal';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import DateDisplay from '@/components/ui/DateDisplay';
import CustomSelect from '@/components/ui/CustomSelect';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import { FileBarChart, CheckCircle2, Download, Eye, Trash2, Send, FileText, Printer } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { exportCorporateSummaryReportToPdf } from '@/lib/pdf-export';
import { API_BASE_URL } from '@/lib/config';
import { controlApi } from '@/lib/control-api';
import { sanitizeTurkishFileName } from '@/lib/export-utils';

interface ControlReportItem {
    id: string;
    code: string;
    ad: string;
    birim: string;
    tarih: string;
    durum: string;
    yazar: string;
    icerik: string;
    isPersistedDoc?: boolean;
}

const getAuthHeaders = (): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
};

const escapeHtml = (value: unknown): string =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

function downloadWordReport(report: ControlReportItem) {
    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="tr">
<head><meta charset="utf-8"><title>${escapeHtml(report.ad)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; padding: 24px; }
  h1 { color: #064e3b; font-size: 18pt; border-bottom: 2px solid #064e3b; padding-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 10pt; }
  td, th { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
  th { background: #f1f5f9; width: 28%; color: #334155; }
  .summary { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; white-space: pre-wrap; }
</style></head>
<body>
  <h1>EMLAK KATILIM TASARRUF FİNANSMAN AŞ - İÇ KONTROL VE UYUM MÜDÜRLÜĞÜ</h1>
  <table>
    <tr><th>Rapor Kodu</th><td>${escapeHtml(report.code)}</td></tr>
    <tr><th>Rapor Başlığı</th><td>${escapeHtml(report.ad)}</td></tr>
    <tr><th>İlgili Birim</th><td>${escapeHtml(report.birim)}</td></tr>
    <tr><th>Rapor Tarihi</th><td>${escapeHtml(formatDate(report.tarih))}</td></tr>
    <tr><th>Durum</th><td>${escapeHtml(report.durum)}</td></tr>
    <tr><th>Hazırlayan</th><td>${escapeHtml(report.yazar)}</td></tr>
  </table>
  <h3>Rapor Özeti ve Değerlendirme</h3>
  <div class="summary">${escapeHtml(report.icerik || 'İçerik belirtilmemiştir.')}</div>
</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeTurkishFileName(report.ad || report.code || 'İç Kontrol Raporu')}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function ControlReportsPageContent() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [unitFilter, setUnitFilter] = useState<string[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedReport, setSelectedReport] = useState<ControlReportItem | null>(null);
    const [confirmDeleteReport, setConfirmDeleteReport] = useState<ControlReportItem | null>(null);
    const [reportsList, setReportsList] = useState<ControlReportItem[]>([]);

    const [newReport, setNewReport] = useState({
        ad: '',
        birim: 'İç Kontrol ve Uyum Müdürlüğü',
        durum: 'TASLAK',
        icerik: '',
    });

    const loadReports = useCallback(async () => {
        setLoading(true);
        try {
            const [docsRes, statsRes, testsRes, defsRes] = await Promise.all([
                fetch(`${API_BASE_URL}/documents?category=IC_KONTROL_RAPOR`, { headers: getAuthHeaders() })
                    .then((r) => (r.ok ? r.json() : []))
                    .catch(() => []),
                controlApi.getStats().catch(() => null),
                controlApi.getTests(undefined, { page: 1, pageSize: 50 }).catch(() => ({ items: [] })),
                controlApi.getDeficiencies({ page: 1, pageSize: 50 }).catch(() => ({ items: [] })),
            ]);

            const rawDocs = Array.isArray(docsRes) ? docsRes : (docsRes?.items || []);
            const mappedDocs: ControlReportItem[] = rawDocs.map((d: any, idx: number) => {
                let meta: any = {};
                try {
                    if (d.content && typeof d.content === 'string' && d.content.startsWith('{')) {
                        meta = JSON.parse(d.content);
                    }
                } catch {}
                return {
                    id: d.id,
                    code: meta.code || `IKR-${new Date(d.createdAt || d.uploadedAt || Date.now()).getFullYear()}-${String(idx + 1).padStart(3, '0')}`,
                    ad: d.title || d.fileName || 'İç Kontrol Raporu',
                    birim: meta.birim || 'İç Kontrol ve Uyum Müdürlüğü',
                    tarih: d.uploadedAt || d.createdAt || new Date().toISOString(),
                    durum: meta.durum || 'ONAYLANDI',
                    yazar: d.uploadedBy || 'İç Kontrol ve Uyum Müdürlüğü',
                    icerik: meta.icerik || `${d.title} - Bilgi Bankası kayıtlı iç kontrol dokümanı (${d.fileName || '-'}).`,
                    isPersistedDoc: true,
                };
            });

            // Canlı veritabanı özet raporu (her zaman güncel verilerle)
            const testCount = (testsRes?.items || []).length;
            const defCount = (defsRes?.items || []).length;
            const liveSummary: ControlReportItem = {
                id: 'live-control-summary',
                code: `IKR-${new Date().getFullYear()}-CANLI`,
                ad: `${new Date().getFullYear()} Dönemi Canlı İç Kontrol Etkinlik Özet Raporu`,
                birim: 'İç Kontrol ve Uyum Müdürlüğü',
                tarih: new Date().toISOString(),
                durum: 'ONAYLANDI',
                yazar: 'Sistem (Otomatik)',
                icerik: `Canlı veritabanı özetine göre sistemde ${statsRes?.totalControls ?? 0} aktif kontrol noktası, ${testCount} kontrol testi ve ${defCount} kontrol eksikliği kayıtlıdır. Genel kontrol etkinlik oranı %${Number(statsRes?.effectivenessRate ?? 0).toFixed(1)} olarak hesaplanmıştır.`,
                isPersistedDoc: false,
            };

            setReportsList([liveSummary, ...mappedDocs]);
        } catch (err: any) {
            showToast(err?.message || 'Raporlar yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadReports();
    }, [loadReports]);

    const handleSaveReport = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newReport.ad.trim()) {
            showToast('Lütfen rapor başlığını giriniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            const code = `IKR-${new Date().getFullYear()}-${String(reportsList.length + 1).padStart(3, '0')}`;
            const payloadContent = JSON.stringify({
                code,
                birim: newReport.birim,
                durum: newReport.durum,
                icerik: newReport.icerik.trim(),
            });
            const res = await fetch(`${API_BASE_URL}/documents`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    title: newReport.ad.trim(),
                    category: 'IC_KONTROL_RAPOR',
                    fileName: `${code}.json`,
                    fileSize: payloadContent.length,
                    mimeType: 'application/json',
                    content: payloadContent,
                    uploadedBy: user?.displayName || user?.username || 'İç Kontrol Uzmanı',
                }),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err?.message || 'Rapor kaydedilemedi.');
            }
            setIsAddModalOpen(false);
            setNewReport({ ad: '', birim: 'İç Kontrol ve Uyum Müdürlüğü', durum: 'TASLAK', icerik: '' });
            showToast(`İç Kontrol Raporu (${code}) veritabanına kaydedildi.`, 'success');
            await loadReports();
        } catch (err: any) {
            showToast(err?.message || 'Rapor oluşturulamadı.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSendToCommittee = async (item: ControlReportItem) => {
        try {
            if (item.isPersistedDoc) {
                const updatedMeta = JSON.stringify({
                    code: item.code,
                    birim: item.birim,
                    durum: 'KURULA SUNULDU',
                    icerik: item.icerik,
                });
                const docRes = await fetch(`${API_BASE_URL}/documents/${item.id}`, {
                    method: 'PUT',
                    headers: getAuthHeaders(),
                    body: JSON.stringify({ content: updatedMeta }),
                });
                if (!docRes.ok) {
                    throw new Error('Rapor durumu veritabanında güncellenemedi.');
                }
            }
            setReportsList((prev) => prev.map((r) => (r.id === item.id ? { ...r, durum: 'KURULA SUNULDU' } : r)));
            showToast(`${item.ad} Denetim Komitesine resmi olarak iletildi ve kaydedildi.`, 'success');
        } catch (err: any) {
            showToast(err?.message || 'İletim kaydı oluşturulamadı.', 'error');
        }
    };

    const handleDeleteConfirmed = async () => {
        if (!confirmDeleteReport) return;
        if (!confirmDeleteReport.isPersistedDoc) {
            showToast('Canlı sistem özet raporu silinemez.', 'warning');
            setConfirmDeleteReport(null);
            return;
        }
        try {
            const res = await fetch(`${API_BASE_URL}/documents/${confirmDeleteReport.id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (!res.ok) throw new Error('Rapor silinemedi.');
            showToast(`${confirmDeleteReport.ad} raporu silindi.`, 'info');
            setConfirmDeleteReport(null);
            await loadReports();
        } catch (err: any) {
            showToast(err?.message || 'Silme işlemi başarısız.', 'error');
        }
    };

    const filteredReports = reportsList.filter((r) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            r.ad.toLocaleLowerCase('tr-TR').includes(q) ||
            r.code.toLocaleLowerCase('tr-TR').includes(q) ||
            r.birim.toLocaleLowerCase('tr-TR').includes(q);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(r.durum);
        const matchesUnit = unitFilter.length === 0 || unitFilter.includes(r.birim);
        return matchesSearch && matchesStatus && matchesUnit;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="İç Kontrol Raporları" subtitle="Dönemsel kontrol değerlendirme raporları, PDF/Word dışa aktarım ve Denetim Komitesi sunumları" />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    title="Onaylanan / Sunulan"
                    value={reportsList.filter((r) => r.durum === 'ONAYLANDI' || r.durum === 'KURULA SUNULDU').length}
                    icon={FileBarChart}
                    color="emerald"
                    subtext="Onaylanan ve Kurula sunulan raporlar"
                    active={statusFilter.length === 2 && statusFilter.includes('ONAYLANDI') && statusFilter.includes('KURULA SUNULDU')}
                    onClick={() => setStatusFilter(
                        statusFilter.length === 2 && statusFilter.includes('ONAYLANDI') && statusFilter.includes('KURULA SUNULDU')
                            ? []
                            : ['ONAYLANDI', 'KURULA SUNULDU']
                    )}
                />
                <StatCard
                    title="Hazırlanan Taslaklar"
                    value={reportsList.filter((r) => r.durum === 'TASLAK').length}
                    icon={CheckCircle2}
                    color="amber"
                    subtext="İnceleme aşamasındaki raporlar"
                    active={statusFilter.length === 1 && statusFilter[0] === 'TASLAK'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'TASLAK' ? [] : ['TASLAK'])}
                />
                <StatCard
                    title="Toplam Kontrol Raporu"
                    value={reportsList.length}
                    icon={Download}
                    color="blue"
                    subtext="Kayıtlı ve canlı rapor sayısı"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
            </div>

            <PageToolbar
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                searchPlaceholder="Rapor koduna veya başlığına göre ara..."
                onRefresh={loadReports}
                filters={
                    <DataFilterPanel
                        data={reportsList}
                        onClear={() => { setStatusFilter([]); setUnitFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'durum', label: 'Durum', accessor: 'durum', value: statusFilter, onChange: setStatusFilter },
                            { id: 'birim', label: 'İlgili Birim', accessor: 'birim', value: unitFilter, onChange: setUnitFilter },
                        ]}
                    />
                }
                showAddButton
                onAddClick={() => setIsAddModalOpen(true)}
                addButtonText="Yeni Rapor Oluştur"
            />

            {loading ? (
                <LoadingState message="İç kontrol raporları yükleniyor..." />
            ) : (
                <DataTable
                    searchTerm={searchTerm}
                    hasActiveFilters={statusFilter.length > 0 || unitFilter.length > 0}
                    onClearFilters={() => { setStatusFilter([]); setUnitFilter([]); setSearchTerm(''); }}
                    columns={[
                        { key: 'code', header: 'Rapor Kodu', sortable: true, render: (item) => <CodeBadge code={item.code}/> },
                        { key: 'ad', header: 'Rapor Başlığı / Konusu', sortable: true, render: (item) => <span className="font-semibold text-slate-900 hover:text-emerald-700 cursor-pointer" onClick={() => setSelectedReport(item)}>{item.ad}</span> },
                        { key: 'birim', header: 'İlgili Birim', sortable: true, render: (item) => <UnitBadge name={item.birim} /> },
                        { key: 'tarih', header: 'Tarih', sortable: true, render: (item) => <DateDisplay value={item.tarih} /> },
                        { key: 'durum', header: 'Durum', sortable: true, render: (item) => <StatusBadge value={item.durum} type="status" /> },
                        {
                            key: 'actions', header: 'İşlemler', align: 'right', render: (item) => (
                                <TableActions items={[
                                    { label: 'Detay Göster', icon: Eye, onClick: () => setSelectedReport(item) },
                                    {
                                        label: 'PDF İndir', icon: Download, onClick: async () => {
                                            await exportCorporateSummaryReportToPdf({
                                                code: item.code,
                                                title: item.ad,
                                                unit: item.birim,
                                                date: item.tarih,
                                                status: item.durum,
                                                author: item.yazar,
                                                summary: item.icerik,
                                                moduleName: 'İç Kontrol Değerlendirme Raporu',
                                                departmentName: 'İç Kontrol ve Uyum Müdürlüğü',
                                            });
                                            showToast(`${item.ad} PDF olarak indirildi.`, 'success');
                                        }
                                    },
                                    {
                                        label: 'Word İndir (.doc)', icon: FileText, onClick: () => {
                                            downloadWordReport(item);
                                            showToast(`${item.ad} Word (.doc) formatında indirildi.`, 'success');
                                        }
                                    },
                                    {
                                        label: 'Yazdır', icon: Printer, onClick: async () => {
                                            await exportCorporateSummaryReportToPdf({
                                                code: item.code,
                                                title: item.ad,
                                                unit: item.birim,
                                                date: item.tarih,
                                                status: item.durum,
                                                author: item.yazar,
                                                summary: item.icerik,
                                                moduleName: 'İç Kontrol Değerlendirme Raporu',
                                                departmentName: 'İç Kontrol ve Uyum Müdürlüğü',
                                            });
                                            showToast(`${item.ad} yazdırmaya hazır PDF formatında oluşturuldu.`, 'success');
                                        }
                                    },
                                    { label: 'Denetim Komitesine Gönder', icon: Send, onClick: () => handleSendToCommittee(item) },
                                    ...(item.isPersistedDoc ? [{ label: 'Sil', icon: Trash2, onClick: () => setConfirmDeleteReport(item), variant: 'danger' as const }] : []),
                                ]} />
                            )
                        }
                    ]}
                    data={filteredReports}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            {selectedReport && (
                <Modal
                    isOpen={!!selectedReport}
                    onClose={() => setSelectedReport(null)}
                    title={`Rapor Detayı - ${selectedReport.code}`}
                    size="lg"
                    footer={
                        <ModalFooter onCancel={() => setSelectedReport(null)} cancelText="Kapat">
                            <Button variant="secondary" leftIcon={<FileText size={14} />} onClick={() => downloadWordReport(selectedReport)}>Word İndir</Button>
                            <Button variant="primary" leftIcon={<Download size={14} />} onClick={async () => {
                                await exportCorporateSummaryReportToPdf({
                                    code: selectedReport.code,
                                    title: selectedReport.ad,
                                    unit: selectedReport.birim,
                                    date: selectedReport.tarih,
                                    status: selectedReport.durum,
                                    author: selectedReport.yazar,
                                    summary: selectedReport.icerik,
                                    moduleName: 'İç Kontrol Değerlendirme Raporu',
                                    departmentName: 'İç Kontrol ve Uyum Müdürlüğü',
                                });
                                showToast(`${selectedReport.ad} PDF olarak indirildi.`, 'success');
                            }}>PDF İndir</Button>
                        </ModalFooter>
                    }
                >
                    <div className="space-y-4 text-xs">
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2">
                            <div className="flex justify-between items-start gap-3">
                                <div>
                                    <h4 className="font-bold text-sm text-slate-900">{selectedReport.ad}</h4>
                                    <p className="text-slate-500 font-medium mt-0.5">Hazırlayan: {selectedReport.yazar}</p>
                                </div>
                                <StatusBadge value={selectedReport.durum} type="status" />
                            </div>
                        </div>
                        <DetailMetaGrid
                            columns={2}
                            items={[
                                { label: 'Sorumlu Birim', value: <UnitBadge name={selectedReport.birim} /> },
                                { label: 'Rapor Tarihi', value: <DateDisplay value={selectedReport.tarih} className="font-bold text-slate-900" /> },
                            ]}
                        />
                        <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                            <span className="text-slate-700 font-bold block">Rapor Özeti:</span>
                            <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{selectedReport.icerik}</p>
                        </div>
                    </div>
                </Modal>
            )}

            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Yeni İç Kontrol Dönem Raporu Oluştur"
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitType="submit"
                        submitForm="control-report-form"
                        submitText={saving ? 'Kaydediliyor...' : 'Raporu Kaydet'}
                        loading={saving}
                    />
                }
            >
                <form id="control-report-form" onSubmit={handleSaveReport} className="space-y-4">
                    <FormInput
                        label="Rapor Başlığı / Tanımı"
                        required
                        placeholder="Örn: 2026 Q3 Dönemsel İç Kontrol Değerlendirme Raporu..."
                        value={newReport.ad}
                        onChange={(e) => setNewReport({ ...newReport, ad: e.target.value })}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <CustomSelect
                            label="Sorumlu Birim"
                            options={['İç Kontrol ve Uyum Müdürlüğü', 'Teftiş Kurulu Müdürlüğü', 'Risk Yönetimi Müdürlüğü', 'Mali İşler Direktörlüğü', 'Operasyon Direktörlüğü', 'Bilgi Teknolojileri Müdürlüğü'].map((d) => ({ value: d, label: d }))}
                            value={newReport.birim}
                            onChange={(val) => setNewReport({ ...newReport, birim: val as string })}
                        />
                        <CustomSelect
                            label="Rapor Durumu"
                            options={[
                                { value: 'TASLAK', label: 'TASLAK' },
                                { value: 'ONAYLANDI', label: 'ONAYLANDI' },
                            ]}
                            value={newReport.durum}
                            onChange={(val) => setNewReport({ ...newReport, durum: val as string })}
                        />
                    </div>
                    <FormTextarea
                        label="Rapor İçerik Özeti"
                        rows={4}
                        placeholder="Rapor kapsamı, test edilen kontroller, tespit edilen eksiklikler..."
                        value={newReport.icerik}
                        onChange={(e) => setNewReport({ ...newReport, icerik: e.target.value })}
                    />
                </form>
            </Modal>

            <ConfirmModal
                isOpen={!!confirmDeleteReport}
                onClose={() => setConfirmDeleteReport(null)}
                onConfirm={handleDeleteConfirmed}
                title="Raporu Sil"
                message={confirmDeleteReport ? `"${confirmDeleteReport.ad}" (${confirmDeleteReport.code}) raporunu silmek istediğinize emin misiniz? Bu işlem geri alınamaz.` : ''}
                confirmText="Evet, Sil"
                cancelText="Vazgeç"
                variant="danger"
            />
        </div>
    );
}

export default function ControlReportsPage() {
    return (
        <RequireRole allowedRoles={['DENETCI', 'GOZETIM_SORUMLUSU', 'KONTROL_YONETICISI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlReportsPageContent />
        </RequireRole>
    );
}
