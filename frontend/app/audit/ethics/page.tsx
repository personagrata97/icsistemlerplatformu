'use client';
import { useAuth } from '@/context/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import { useState, useEffect, useRef } from 'react';
import { Suspense } from 'react';
import { Search, Filter, Eye, ChevronDown, Download, RefreshCw, Plus, X, Edit2, MessageSquare, ExternalLink, UserPlus, LayoutDashboard, List, AlertTriangle, CheckCircle, Calendar } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { useSearchParams } from 'next/navigation';
import { getRiskColor, formatDate } from '@/lib/audit-utils';
import { auditApi } from '@/lib/audit-api';
import RefreshButton from '@/components/ui/RefreshButton';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import CustomSelect from '@/components/ui/CustomSelect';
import StatusBadge from '@/components/ui/StatusBadge';
import CreateEthicsReportModal from '@/components/audit/modals/CreateEthicsReportModal';
import ViewEthicsReportModal from '@/components/audit/modals/ViewEthicsReportModal';
import AssignEthicsAdvisorModal from '@/components/audit/modals/AssignEthicsAdvisorModal';
import EthicsDashboard from '@/components/audit/EthicsDashboard';
import StatCard from '@/components/ui/StatCard';
import EmptyState from '@/components/ui/EmptyState';
import Tooltip from '@/components/ui/Tooltip';
import { useAuditTitle } from '@/context/AuditTitleContext';
import LoadingState from '@/components/ui/LoadingState';
import Pagination from '@/components/ui/Pagination';
import Button from '@/components/ui/Button';
import TableActions from '@/components/ui/TableActions';
import PageToolbar from '@/components/ui/PageToolbar';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PersonCell from '@/components/ui/PersonCell';
import useUrlTab from '@/hooks/useUrlTab';

interface EthicsReport {
    id: string;
    type: string;
    source: string;
    date: string;
    status: 'Yeni' | 'İnceleniyor' | 'Kapatıldı';
    priority: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';
    description?: string;
    reporter?: string;
    trackingCode?: string;
    slaDeadline?: string;
    created_at?: string;
    assignee?: { id: string; displayName: string; title?: string };
}

// SLA calculation helper
const getSlaStatus = (item: EthicsReport) => {
    if (!item.slaDeadline || item.status === 'Kapatıldı') return null;
    const deadline = new Date(item.slaDeadline);
    const now = new Date();
    const diffDays = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { text: `${Math.abs(diffDays)} Gün Gecikti`, color: 'text-red-600', isOverdue: true };
    if (diffDays <= 3) return { text: `${diffDays} Gün Kaldı`, color: 'text-amber-600', isOverdue: false };
    return { text: `${diffDays} Gün Kaldı`, color: 'text-green-600', isOverdue: false };
};

const TYPE_MAP: Record<string, string> = {
 'Cikar': 'Çıkar Çatışması',
 'Soruşturma': 'Soruşturma',
 'Inceleme': 'İnceleme',
 'Diger': 'Diğer',
 'Yolsuzluk': 'Yolsuzluk',
 'Mevzuat': 'Mevzuat İhlali',
 'Genel Sikayet': 'Genel Şikayet'
};

const SOURCE_MAP: Record<string, string> = {
 'Public Web': 'Açık Web',
 'Internal Portal': 'İç Portal',
 'E-posta': 'E-posta',
 'Yüz Yüze': 'Yüz Yüze',
 'Web Form': 'Web Formu',
 'Manuel Giriş': 'Manuel Giriş',
};

function EthicsPageContent() {
    const { setTitle, setSubtitle } = useAuditTitle();
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    // Genel bakış bütün bildirimlerin özetidir; inceleyici yalnızca kendisine atananların listesini görür.
    const { yetkili } = useAuth();
    const tumunuGorur = yetkili('ETHICS:VIEW_ALL');
    const [viewMode, setViewMode] = useUrlTab(['dashboard', 'list'] as const, tumunuGorur ? 'dashboard' : 'list');
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState<string[]>([]);
    const [filterPriority, setFilterPriority] = useState<string[]>([]);
    const [filterOverdue, setFilterOverdue] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showViewModal, setShowViewModal] = useState(false);
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [selectedItem, setSelectedItem] = useState<EthicsReport | null>(null);

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const itemsPerPage = 10;

    const [items, setItems] = useState<any[]>([]);
    const [stats, setStats] = useState<any>(null);

    useEffect(() => {
        setTitle('Gelen Bildirimler');
        setSubtitle('Etik ihlal bildirimleri ve inceleme süreçleri');
        loadData();
    }, [currentPage]);

    // URL parametrelerini doğrudan bağlantı için işle
    const searchParams = useSearchParams();
    const linkedId = searchParams.get('id');

    useEffect(() => {
        if (linkedId && items.length > 0) {
            const linkedReport = items.find(item => item.id === linkedId || item.trackingCode === linkedId);
            if (linkedReport) {
                // Determine if we should switch to list view or just open modal
                // Let's just open the modal, user can see background
                setSelectedItem(linkedReport);
                setShowViewModal(true);
                // Optional: Scroll to item or switch view? 
                // Creating a seamless experience:
                if (viewMode !== 'list') setViewMode('list');
            }
        }
    }, [linkedId, items]);

    const loadData = async (showOverlay = true) => {
        try {
            if (showOverlay) setLoading(true);
            const [reportsData, statsData] = await Promise.all([
                auditApi.getEthicsReports({ page: currentPage, pageSize: itemsPerPage }),
                tumunuGorur ? auditApi.getEthicsStats() : null
            ]);
            const reportItems = reportsData?.items || (Array.isArray(reportsData) ? reportsData : []);
            setItems(reportItems);
            setTotalItems(reportsData?.total ?? reportItems.length);
            setStats(statsData);
        } catch (error) {
            showToast(error instanceof Error ? error.message : 'Veriler yüklenirken hata oluştu', 'error');
            setItems([]);
            setTotalItems(0);
        } finally {
            setLoading(false);
        }
    };

    const handleAddReport = async (data: any, files: File[]) => {
        try {
            const report = await auditApi.createEthicsReport({
                ...data,
                source: data.source || 'Manuel Giriş'
            });

            if (files && files.length > 0 && report.trackingCode) {
                // Upload files one by one
                for (const file of files) {
                    try {
                        await auditApi.uploadEthicsEvidence(report.trackingCode, file);
                    } catch (uploadError) {
                        console.error('File upload failed', uploadError);
                        showToast(`${file.name} yüklenemedi`, 'warning');
                    }
                }
            }

            showToast('Bildirim eklendi', 'success');
            loadData();
            return report;
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Bildirim eklenirken hata oluştu'), 'error');
            throw error;
        }
    };

    const handleView = (item: EthicsReport) => {
        setSelectedItem(item);
        setShowViewModal(true);
    };

    const handleStatusChange = async (item: any, newStatus: string) => {
        try {
            await auditApi.updateEthicsReport(item.id, newStatus);
            showToast(`Durum güncellendi: ${newStatus}`, 'success');
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Durum güncellerken hata oluştu'), 'error');
        }
    };

    const clearFilters = () => {
        setFilterStatus([]);
        setFilterPriority([]);
        setFilterOverdue(false);
        setSearchTerm('');
    };

    const filteredItems = items.filter(item => {
        const matchesSearch = item.type.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            item.description?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesStatus = filterStatus.length === 0 || filterStatus.includes(item.status);
        const matchesPriority = filterPriority.length === 0 || filterPriority.includes(item.priority);
        
        const sla = getSlaStatus(item);
        const matchesOverdue = !filterOverdue || !!sla?.isOverdue;

        return matchesSearch && matchesStatus && matchesPriority && matchesOverdue;
    });

    // DİNAMİK SCORECARD SAYILARI - DİĞER FİLTRELERLE UYUMLU ENTEGRE
    const activeOpenCount = items.filter(item => {
        const matchesSearch = item.type.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            item.description?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesPriority = filterPriority.length === 0 || filterPriority.includes(item.priority);
        const sla = getSlaStatus(item);
        const matchesOverdue = !filterOverdue || !!sla?.isOverdue;
        return matchesSearch && matchesPriority && matchesOverdue && item.status === 'Yeni';
    }).length;

    const activeInvestigatingCount = items.filter(item => {
        const matchesSearch = item.type.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            item.description?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesPriority = filterPriority.length === 0 || filterPriority.includes(item.priority);
        const sla = getSlaStatus(item);
        const matchesOverdue = !filterOverdue || !!sla?.isOverdue;
        return matchesSearch && matchesPriority && matchesOverdue && item.status === 'İnceleniyor';
    }).length;

    const activeClosedCount = items.filter(item => {
        const matchesSearch = item.type.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            item.description?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesPriority = filterPriority.length === 0 || filterPriority.includes(item.priority);
        const sla = getSlaStatus(item);
        const matchesOverdue = !filterOverdue || !!sla?.isOverdue;
        return matchesSearch && matchesPriority && matchesOverdue && item.status === 'Kapatıldı';
    }).length;

    const activeOverdueCount = items.filter(item => {
        const matchesSearch = item.type.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            item.description?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesPriority = filterPriority.length === 0 || filterPriority.includes(item.priority);
        const matchesStatus = filterStatus.length === 0 || filterStatus.includes(item.status);
        const sla = getSlaStatus(item);
        return matchesSearch && matchesPriority && matchesStatus && !!sla?.isOverdue;
    }).length;

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filterStatus, filterPriority, filterOverdue]);

    return (
        <>
            <PageHeader title="Gelen Bildirimler" subtitle="Etik bildirimlerin alınması, inceleme süreçleri ve vaka dosyaları" />
            <CreateEthicsReportModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onSave={handleAddReport}
            />

            <ViewEthicsReportModal
                isOpen={showViewModal}
                onClose={() => setShowViewModal(false)}
                report={selectedItem}
                onStatusChange={handleStatusChange}
                onRefresh={loadData}
            />

            {loading && items.length === 0 && <LoadingState fullscreen message="Etik bildirimleri yükleniyor..." />}

            {tumunuGorur && (
                <div className="mb-4">
                    <SegmentedTabs
                        tabs={[
                            { id: 'dashboard', label: 'Genel Bakış', icon: LayoutDashboard },
                            { id: 'list', label: 'Liste', icon: List }
                        ]}
                        activeTab={viewMode}
                        onChange={(id) => setViewMode(id as 'list' | 'dashboard')}
                    />
                </div>
            )}

            {/* Content Area */}
            {viewMode === 'dashboard' && stats ? (
                <EthicsDashboard stats={stats} />
            ) : (
                /* List View Content */
                <div className="space-y-6">
                    {/* Basic KPI Cards for List View - DYNAMIC & INTERACTIVE */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
                        <StatCard
                            title="Açık (Yeni)"
                            value={activeOpenCount}
                            tone="danger"
                            icon={<AlertTriangle size={20} />}
                            active={filterStatus.includes('Yeni')}
                            onClick={() => {
                                if (filterStatus.includes('Yeni')) {
                                    setFilterStatus(filterStatus.filter(s => s !== 'Yeni'));
                                } else {
                                    setFilterStatus([...filterStatus, 'Yeni']);
                                }
                            }}
                        />
                        <StatCard
                            title="İnceleniyor"
                            value={activeInvestigatingCount}
                            tone="info"
                            icon={<Search size={20} />}
                            active={filterStatus.includes('İnceleniyor')}
                            onClick={() => {
                                if (filterStatus.includes('İnceleniyor')) {
                                    setFilterStatus(filterStatus.filter(s => s !== 'İnceleniyor'));
                                } else {
                                    setFilterStatus([...filterStatus, 'İnceleniyor']);
                                }
                            }}
                        />
                        <StatCard
                            title="Kapatılan"
                            value={activeClosedCount}
                            tone="success"
                            icon={<CheckCircle size={20} />}
                            active={filterStatus.includes('Kapatıldı')}
                            onClick={() => {
                                if (filterStatus.includes('Kapatıldı')) {
                                    setFilterStatus(filterStatus.filter(s => s !== 'Kapatıldı'));
                                } else {
                                    setFilterStatus([...filterStatus, 'Kapatıldı']);
                                }
                            }}
                        />
                        <StatCard
                            title="Geciken"
                            value={activeOverdueCount}
                            tone="planned"
                            icon={<AlertTriangle size={20} />}
                            active={filterOverdue}
                            onClick={() => setFilterOverdue(!filterOverdue)}
                        />
                    </div>

                    <PageToolbar
                        searchPlaceholder="Bildirim ara..."
                        searchValue={searchTerm}
                        onSearchChange={setSearchTerm}
                        onRefresh={() => loadData(false)}
                        showAddButton={true}
                        onAddClick={() => setShowAddModal(true)}
                        addButtonText="Manuel Bildirim Ekle"
                        showExportButton={true}
                        onExportClick={() => {
                            const rows = items.map((item) => ({
                                'Takip Kodu': item.trackingCode || '-',
                                'Başlık': item.title || '-',
                                'Tür': TYPE_MAP[item.type] || item.type || '-',
                                'Kaynak': SOURCE_MAP[item.source] || item.source || '-',
                                'Öncelik': item.priority || '-',
                                'Durum': item.status || '-',
                                'Sorumlu Müfettiş': item.assignee?.displayName || 'Atanmadı',
                                'Tarih': item.date || (item.created_at ? new Date(item.created_at).toLocaleDateString('tr-TR') : '-'),
                                'SLA Bitiş Tarihi': item.slaDeadline ? new Date(item.slaDeadline).toLocaleDateString('tr-TR') : '-',
                            }));
                            auditApi.exportToExcel(rows, 'Etik Hattı Bildirimleri');
                            showToast('Etik bildirimleri dışa aktarıldı', 'success');
                        }}
                        filters={
                            <DataFilterPanel
                                data={items}
                                onClear={clearFilters}
                                fields={[
                                    {
                                        id: 'status',
                                        label: 'Durum',
                                        accessor: 'status',
                                        value: filterStatus,
                                        onChange: setFilterStatus,
                                        placeholder: 'Durum Seçiniz',
                                        baseOptions: [
                                            { value: 'Yeni', label: 'Yeni' },
                                            { value: 'İnceleniyor', label: 'İnceleniyor' },
                                            { value: 'Kapatıldı', label: 'Kapatıldı' },
                                        ],
                                    },
                                    {
                                        id: 'priority',
                                        label: 'Öncelik',
                                        accessor: 'priority',
                                        value: filterPriority,
                                        onChange: setFilterPriority,
                                        placeholder: 'Öncelik Seçiniz',
                                        baseOptions: [
                                            { value: 'Kritik', label: 'Kritik' },
                                            { value: 'Yüksek', label: 'Yüksek' },
                                            { value: 'Orta', label: 'Orta' },
                                            { value: 'Düşük', label: 'Düşük' },
                                        ],
                                    },
                                ]}
                            />
                        }
                    />

                    <DataTable
                        columns={[
                            {
                                key: 'type',
                                header: 'Bildirim Konusu',
                                sortable: true,
                                render: (item: any) => (
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-primary/5 text-primary rounded-lg shrink-0">
                                            <MessageSquare size={16} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-gray-900 font-semibold line-clamp-1">{TYPE_MAP[item.type] || item.type}</span>
                                            <span className="text-[10px] text-gray-400 tabular-nums tracking-tighter uppercase">{item.trackingCode || 'NO-CODE'}</span>
                                        </div>
                                    </div>
                                )
                            },
                            {
                                key: 'source',
                                header: 'Kaynak',
                                sortable: true,
                                width: '150px',
                                render: (item: any) => {
                                    const srcName = item.source || 'Web Form';
                                    return <span className="text-gray-600 font-medium">{SOURCE_MAP[srcName] || srcName}</span>;
                                }
                            },
                            {
                                key: 'date',
                                header: 'Tarih / Süre',
                                sortable: true,
                                width: '180px',
                                render: (item: any) => {
                                    const sla = getSlaStatus(item);
                                    return (
                                        <div className="flex flex-col">
                                            <div className="cell-date mb-0.5">
                                                {(item.created_at || item.date) ? (
                                                    <>
                                                        <Calendar size={14} className="text-gray-400 shrink-0" />
                                                        {item.created_at ? formatDate(item.created_at) : item.date}
                                                    </>
                                                ) : (
                                                    <span className="text-slate-400">Belirtilmedi</span>
                                                )}
                                            </div>
                                            {sla && (
                                                <span className={`text-[10px] font-bold ${sla.color}`}>
                                                    {sla.text}
                                                </span>
                                            )}
                                        </div>
                                    );
                                }
                            },
                            {
                                key: 'assignee',
                                header: 'Sorumlu',
                                sortable: true,
                                width: '180px',
                                render: (item: any) => (
                                    <PersonCell name={item.assignee?.displayName || 'Atama Bekliyor'} className="!w-auto text-xs" />
                                )
                            },
                            {
                                key: 'priority',
                                header: 'Öncelik',
                                sortable: true,
                                type: 'risk',
                                width: '120px',
                                render: (item: any) => <StatusBadge type="risk" value={item.priority === 'Düşük' ? 'Düşük' : item.priority} />
                            },
                            {
                                key: 'status',
                                header: 'Durum',
                                sortable: true,
                                width: '150px',
                                render: (item: any) => <StatusBadge type="status" value={item.status} />
                            },
                            {
                                key: 'actions',
                                header: 'İşlemler',
                                width: '150px',
                                align: 'center',
                                render: (item: any) => (
                                    <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                        <TableActions
                                            items={[
                                                { label: 'Detayı İncele', icon: Eye, onClick: () => handleView(item) }
                                            ]}
                                        />
                                    </div>
                                )
                            }
                        ]}
                        data={filteredItems}
                        loading={loading}
                        rowKey="id"
                        paginated={true}
                        manualPagination={true}
                        currentPage={currentPage}
                        totalItems={totalItems}
                        onPageChange={setCurrentPage}
                        itemsPerPage={itemsPerPage}
                        itemUnit="bildirim"
                        emptyIcon={MessageSquare}
                        emptyTitle="Bildirim Bulunamadı"
                        emptyDescription="Arama kriterlerinize uygun veya sistemde kayıtlı bir etik bildirim bulunmuyor."
                        className="shadow-sm border border-gray-100"
                        searchTerm={searchTerm}
                        onClearFilters={() => {
                            setSearchTerm('');
                            setFilterStatus([]);
                            setFilterPriority([]);
                        }}
                    />
                </div>
            )}

            <AssignEthicsAdvisorModal
                isOpen={showAssignModal}
                onClose={() => setShowAssignModal(false)}
                reportId={selectedItem?.id || null}
                currentAssigneeId={selectedItem?.assignee?.id} // Assuming assignee object has id, adapt if needed
                onAssign={loadData}
            />
        </>
    );
}


import { getUserErrorMessage } from '@/lib/error-utils';

export default function EthicsPage() {
  return (
  <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><LoadingState message="Sayfa Yükleniyor..." /></div>}>
    <EthicsPageContent />
  </Suspense>
  );
}
