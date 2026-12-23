'use client';
import { useState, useEffect } from 'react';
import { Search, Plus, Filter, FileText, Download, MoreVertical, Eye, Share2, Printer, Archive, Trash2, CheckCircle, Clock, AlertTriangle, FileBarChart, Shield, Activity, BarChart2, Layers } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuditHeader from '@/components/shared/ModuleHeader';
import StatCard from '@/components/ui/StatCard';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import PageHeader from '@/components/ui/PageHeader';
import ReportGenerationModal from '@/components/audit/ReportGenerationModal';
import Pagination from '@/components/ui/Pagination';
import RefreshButton from '@/components/ui/RefreshButton';
import EmptyState from '@/components/ui/EmptyState';
import Tooltip from '@/components/ui/Tooltip';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import TableActions from '@/components/ui/TableActions';
import Button from '@/components/ui/Button';
import PageToolbar from '@/components/ui/PageToolbar';
import PartialCopyModal from '@/components/audit/PartialCopyModal';
import RequireRole from '@/components/auth/RequireRole';
import { getUserErrorMessage } from '@/lib/error-utils';

interface ReportStats {
    totalAudits: number;
    completedAudits: number;
    openFindings: number;
    closedFindings: number;
    criticalFindings: number;
    avgDuration: number;
}

function ReportsPageContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<ReportStats>({
        totalAudits: 0,
        completedAudits: 0,
        openFindings: 0,
        closedFindings: 0,
        criticalFindings: 0,
        avgDuration: 0
    });
    const [generatedReports, setGeneratedReports] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [periodFilter, setPeriodFilter] = useState<string[]>([]);
    const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
    const [isPartialModalOpen, setIsPartialModalOpen] = useState(false);
    const [sortColumn, setSortColumn] = useState<string>('generatedAt');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const itemsPerPage = 10;

    const REPORT_TYPE_LABELS: Record<string, string> = {
        'Faaliyet Raporu': 'Faaliyet Raporu',
        'activity': 'Faaliyet Raporu',
        'annual-activity': 'Yıllık Faaliyet Raporu',
        'Denetim Komitesi Sunumu': 'Denetim Komitesi Sunumu',
        'Yönetim Kurulu Raporu': 'Yönetim Kurulu Raporu',
        'board': 'Yönetim Kurulu Raporu',
        'Bulgu Özeti': 'Bulgu Özeti Raporu',
        'finding-summary': 'Bulgu Özeti Raporu',
        'Bulgu Yaşlandırma': 'Bulgu Yaşlandırma Raporu',
        'finding-aging': 'Bulgu Yaşlandırma Raporu',
        'Risk Matrisi': 'Denetim Evreni Risk Matrisi',
        'risk-assessment': 'Risk Değerlendirme Raporu',
        'risk-matrix': 'Risk Matrisi',
        'Denetim Planı İlerleme': 'Plan İlerleme Raporu',
        'plan-progress': 'Plan İlerleme Raporu',
        'audit_docx': 'Denetim Raporu (Word)',
    };

    /** Veritabanındaki İngilizce rapor başlığını Türkçeye çevirir ve çift 'Raporu' kelimesini engeller */
    const translateTitle = (title: string): string => {
        let translated = title;
        for (const [eng, tr] of Object.entries(REPORT_TYPE_LABELS)) {
            if (title.toLowerCase().startsWith(eng.toLowerCase())) {
                translated = title.replace(new RegExp(`^${eng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), tr);
                break;
            }
        }
        // "Raporu Raporu" tekrarını temizle
        return translated.replace(/Raporu\s+Raporu/gi, 'Raporu');
    };

    const handleSort = (columnKey: string) => {
        if (sortColumn === columnKey) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortColumn(columnKey);
            setSortDirection('asc');
        }
    };



    useEffect(() => {
        loadData();
    }, [page]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [reports, statsData] = await Promise.all([
                auditApi.getGeneratedReports({ page, pageSize: itemsPerPage }),
                auditApi.getExecutiveStats()
            ]);

            const items = reports?.items || (Array.isArray(reports) ? reports : []);
            setGeneratedReports(items);
            setTotalItems(reports?.total ?? items.length);

            setStats({
                totalAudits: statsData.totalAudits || 0,
                completedAudits: statsData.completedAudits || 0,
                openFindings: statsData.openFindings || 0,
                closedFindings: (statsData.totalFindings || 0) - (statsData.openFindings || 0),
                criticalFindings: statsData.criticalFindings || 0,
                avgDuration: statsData.avgDuration || 0
            });

        } catch (error) {
            console.error('Rapor verisi yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Veriler yüklenirken hata oluştu'), 'error');
            setGeneratedReports([]);
            setTotalItems(0);
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadReport = async (id: string, fileName: string) => {
        try {
            showToast('Rapor indiriliyor...', 'info');
            const blob = await auditApi.downloadReport(id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İndirme başarısız'), 'error');
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Raporlar"
                subtitle="Oluşturulan tüm denetim, risk ve faaliyet raporlarının merkezi arşivi"
            />

            {/* Stats Cards - Dashboard Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-2">
                <StatCard
                    title="Toplam Denetim"
                    value={stats.totalAudits}
                    tone="total"
                    icon={<FileBarChart size={20} />}
                    onClick={() => router.push('/audit')}
                />
                <StatCard
                    title="Tamamlanan"
                    value={stats.completedAudits}
                    tone="success"
                    icon={<CheckCircle size={20} />}
                    subtext={`%${stats.totalAudits > 0 ? Math.round((stats.completedAudits / stats.totalAudits) * 100) : 0} Tamamlanma`}
                    onClick={() => router.push('/audit')}
                />
                <StatCard
                    title="Açık Bulgu"
                    value={stats.openFindings}
                    tone="warning"
                    icon={<AlertTriangle size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />
                <StatCard
                    title="Kapalı Bulgu"
                    value={stats.closedFindings}
                    color="emerald"
                    icon={<Shield size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />
                <StatCard
                    title="Kritik Risk"
                    value={stats.criticalFindings}
                    tone="critical"
                    icon={<Activity size={20} />}
                    onClick={() => router.push('/audit/findings')}
                />

                <StatCard
                    title="Ortalama Süre"
                    value={`${stats.avgDuration || 0} Gün`}
                    tone="planned"
                    icon={<Activity size={20} />}
                />
            </div>

            {/* Standardized Toolbar */}
            <PageToolbar
                searchPlaceholder="Rapor ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                filters={
                    <DataFilterPanel
                        data={generatedReports}
                        onClear={() => { setTypeFilter([]); setPeriodFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'type', label: 'Rapor Türü', accessor: 'type', labelMap: REPORT_TYPE_LABELS, value: typeFilter, onChange: setTypeFilter },
                            { id: 'period', label: 'Dönem', accessor: 'period', value: periodFilter, onChange: setPeriodFilter },
                        ]}
                    />
                }
                onRefresh={loadData}
                showAddButton={true}
                onAddClick={() => setIsGenerateModalOpen(true)}
                addButtonText="Yeni Rapor Oluştur"
                rightActions={
                    <div className="flex gap-2">
                        <Button variant="secondary" leftIcon={<Layers size={18} />} onClick={() => setIsPartialModalOpen(true)}>
                            Kısmi Nüsha Dağıtımı
                        </Button>
                        <Button variant="secondary" leftIcon={<FileBarChart size={18} />} onClick={() => {
                            setIsGenerateModalOpen(true);
                        }}>Faaliyet Raporu</Button>
                    </div>
                }
            />

            {/* Generated Reports History Table - Standardized */}
            <DataTable
                columns={[
                    {
                        key: 'title',
                        header: 'Rapor Adı',
                        render: (item: any) => {
                            const isWord = item.type === 'audit_docx' || String(item.type || '').includes('Word') || String(item.filePath || '').toLowerCase().endsWith('.docx');
                            return (
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg shrink-0 ${isWord ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-600'}`}>
                                        <FileText size={18} />
                                    </div>
                                    <span className="font-medium text-gray-900">{translateTitle(item.title)}</span>
                                </div>
                            );
                        }
                    },
                    {
                        key: 'type',
                        header: 'Tür',
                        sortable: true,
                        render: (item: any) => (
                            <span className="bg-gray-100 text-gray-700 py-1 px-2.5 rounded text-xs font-medium border border-gray-200">
                                {REPORT_TYPE_LABELS[item.type] || item.type}
                            </span>
                        )
                    },
                    {
                        key: 'period',
                        header: 'Dönem',
                        sortable: true,
                        render: (item: any) => <span className="tabular-nums text-gray-600">{item.period}</span>
                    },
                    {
                        key: 'generatedBy',
                        header: 'Oluşturan',
                        type: 'user'
                    },
                    {
                        key: 'generatedAt',
                        header: 'Tarih',
                        type: 'datetime',
                        sortable: true
                    },
                    {
                        key: 'actions',
                        header: '',
                        width: '60px',
                        align: 'right',
                        render: (item: any) => (
                            <TableActions
                                items={[
                                    {
                                        label: 'Raporu İndir',
                                        icon: Download,
                                        onClick: () => {
                                            const isWord = item.type === 'audit_docx' || String(item.type || '').includes('Word') || String(item.filePath || '').toLowerCase().endsWith('.docx');
                                            const fallbackExt = isWord ? 'docx' : 'pdf';
                                            return handleDownloadReport(
                                                item.id,
                                                item.downloadFileName || `${item.title || 'Denetim Raporu'}.${fallbackExt}`
                                            );
                                        }
                                    }
                                ]}
                            />
                        )
                    }
                ]}
                data={generatedReports.filter((item: any) => {
                    const q = searchTerm.toLocaleLowerCase('tr-TR');
                    const matchesSearch = !q ||
                        (item.title && translateTitle(item.title).toLocaleLowerCase('tr-TR').includes(q)) ||
                        (item.type && (REPORT_TYPE_LABELS[item.type] || item.type).toLocaleLowerCase('tr-TR').includes(q)) ||
                        (item.generatedBy && item.generatedBy.toLocaleLowerCase('tr-TR').includes(q));
                    const matchesType = typeFilter.length === 0 || typeFilter.includes(item.type || '');
                    const matchesPeriod = periodFilter.length === 0 || periodFilter.includes(item.period || '');
                    return matchesSearch && matchesType && matchesPeriod;
                })}
                loading={loading}
                searchTerm={searchTerm}
                hasActiveFilters={typeFilter.length > 0 || periodFilter.length > 0}
                onClearFilters={() => { setTypeFilter([]); setPeriodFilter([]); setSearchTerm(''); }}
                rowKey="id"
                paginated={true}
                manualPagination={true}
                currentPage={page}
                totalItems={totalItems}
                onPageChange={setPage}
                itemsPerPage={itemsPerPage}
                sortColumn={sortColumn}
                sortDirection={sortDirection}
                onSort={handleSort}
                emptyIcon={FileText}
                emptyTitle="Henüz Rapor Yok"
                emptyDescription="Sistemde henüz oluşturulmuş bir rapor kaydı bulunmuyor."
            />

            <ReportGenerationModal
                isOpen={isGenerateModalOpen}
                onClose={() => setIsGenerateModalOpen(false)}
                onGenerate={loadData}
            />
            <PartialCopyModal
                isOpen={isPartialModalOpen}
                onClose={() => setIsPartialModalOpen(false)}
            />
        </div>
    );
}

export default function ReportsPage() {
    return (
        <RequireRole allowedRoles={['MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ReportsPageContent />
        </RequireRole>
    );
}
