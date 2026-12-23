'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import CreateFindingModal from '@/components/audit/CreateFindingModal';
import FindingsTable from '@/components/audit/FindingsTable';
import FindingDetailModal from '@/components/modals/FindingDetailModal';
import PageTabs from '@/components/shared/PageTabs';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import LoadingState from '@/components/ui/LoadingState';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import Pagination from '@/components/ui/Pagination';
import StatCard from '@/components/ui/StatCard';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useAuditTitle } from '@/context/AuditTitleContext';
import { auditApi, Audit, Finding } from '@/lib/audit-api';
import { formatDate } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { BULGU, BULGU_DURUM_SECENEKLERI, ONAY_BEKLEYEN, SONUCLANMIS, TAKIPTEKI } from '@/lib/finding-status';

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
/** Bulgunun yılı: kaydın açıldığı yıl */
const bulguYili = (f: any) => String(new Date(f.created_at).getFullYear());

function FindingsPageInner() {
    const { user, yetkili } = useAuth();
    const { showToast } = useToast();
    const { refreshTrashCount } = useAuditTitle();
    const [findings, setFindings] = useState<Finding[]>([]);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [loading, setLoading] = useState(true);

    // Filtreler
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRisk, setFilterRisk] = useState<string[]>([]);
    const [filterStatus, setFilterStatus] = useState<string[]>([]);
    const [filterAudit, setFilterAudit] = useState<string[]>([]);
    const [filterInspector, setFilterInspector] = useState<string[]>([]);
    const [filterYear, setFilterYear] = useState<string[]>([]);

    // Modal durumları
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

    // Sayfalama durumu
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    useEffect(() => {
        loadData();
    }, []);

    const searchParams = useSearchParams();
    const linkedId = searchParams.get('id');
    const linkedStatus = searchParams.get('status');
    const linkedRisk = searchParams.get('risk');

    useEffect(() => {
        if (linkedStatus) {
            setFilterStatus(linkedStatus.split(','));
        }
        if (linkedRisk) {
            setFilterRisk(linkedRisk.split(','));
        }
    }, [linkedStatus, linkedRisk]);

    // Bağlantıyla gelinen bulgu bir kez açılır; liste tazelenince yeniden açılmaz
    const acilan = useRef<string | null>(null);
    useEffect(() => {
        if (!linkedId || acilan.current === linkedId) return;
        const bulgu = findings.find(f => String(f.id) === linkedId || f.code === linkedId);
        if (!bulgu) return;
        acilan.current = linkedId;
        setSelectedFinding(bulgu);
        setIsDetailModalOpen(true);
    }, [linkedId, findings]);

    const loadData = async (showOverlay = true) => {
        try {
            if (showOverlay) setLoading(true);
            const [findingsData, auditsData] = await Promise.all([
                auditApi.getFindings({ page: 1, pageSize: 500 }),
                auditApi.getAudits({ page: 1, pageSize: 500 }),
            ]);
            setFindings(findingsData?.items ?? []);
            setAudits(auditsData?.items ?? []);
        } catch (err: any) {
            showToast(getUserErrorMessage(err, 'Bulgular okunamadı.'), 'error');
        } finally {
            if (showOverlay) setLoading(false);
        }
    };

    const handleView = async (finding: Finding) => {
        try {
            setLoading(true);
            const fullFinding = await auditApi.getFinding(String(finding.id));
            setSelectedFinding(fullFinding || finding);
        } catch (e) {
            setSelectedFinding(finding);
        } finally {
            setLoading(false);
            setIsDetailModalOpen(true);
        }
    };

    const handleEditFinding = (finding: Finding) => {
        setSelectedFinding(finding);
        setIsCreateModalOpen(true);
    };

    const yenile = async () => {
        await loadData(false);
        refreshTrashCount();
    };

    // Kartlardaki sayılar risk ve durum süzgecinden önceki kayıtlardandır
    const aranan = searchTerm.toLocaleLowerCase('tr-TR');
    const baseFindings = findings.filter(f =>
        [f.title, f.code, f.description].some(m => (m ?? '').toLocaleLowerCase('tr-TR').includes(aranan))
        && (!filterAudit.length || filterAudit.includes(String(f.auditId)))
        && (!filterInspector.length || filterInspector.includes(f.assignedUserId ?? ''))
        && (!filterYear.length || filterYear.includes(bulguYili(f))));
    const filteredFindings = baseFindings.filter(f =>
        (!filterRisk.length || filterRisk.includes(f.riskLevel)) && (!filterStatus.length || filterStatus.includes(f.status)));
    const mufettisler = [...new Map(findings.filter(f => f.assignedUserId).map(f => [f.assignedUserId!, (f.assignedUser as any)?.displayName ?? '-']))]
        .map(([value, label]) => ({ value, label }));
    const yillar = [...new Set(findings.map(bulguYili))].sort().reverse().map(y => ({ value: y, label: y }));

    // Filtre değiştiğinde sayfayı sıfırla
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filterRisk, filterStatus, filterAudit, filterInspector, filterYear]);

    // Sayfalanmış bulgular
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const paginatedFindings = filteredFindings.slice(indexOfFirstItem, indexOfLastItem);

    const canCreate = yetkili('AUDIT:CREATE');

    const renderStats = () => {
        const toggleRiskFilter = (risk: string) => {
            if (filterRisk.includes(risk)) {
                setFilterRisk(filterRisk.filter(r => r !== risk));
            } else {
                setFilterRisk([...filterRisk, risk]);
            }
        };

        // Kart birden çok durumu topluyorsa süzgeç de hepsini birlikte açıp kapatır
        const secili = (durumlar: string[]) => durumlar.every(d => filterStatus.includes(d));
        const durumKarti = (title: string, durumlar: string[], tone: 'neutral' | 'warning' | 'info' | 'success') => (
            <StatCard
                title={title}
                value={baseFindings.filter(f => durumlar.includes(f.status)).length}
                tone={tone}
                active={secili(durumlar)}
                onClick={() => setFilterStatus(secili(durumlar) ? filterStatus.filter(s => !durumlar.includes(s)) : [...new Set([...filterStatus, ...durumlar])])}
            />
        );

        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-6">
                <StatCard
                    title="Toplam"
                    value={baseFindings.length}
                    tone="total"
                    active={filterRisk.length === 0 && filterStatus.length === 0}
                    onClick={() => { setFilterRisk([]); setFilterStatus([]); }}
                />
                <StatCard
                    title="Kritik"
                    value={baseFindings.filter(f => f.riskLevel === 'Kritik').length}
                    color="rose"
                    active={filterRisk.includes('Kritik')}
                    onClick={() => toggleRiskFilter('Kritik')}
                />
                <StatCard
                    title="Yüksek"
                    value={baseFindings.filter(f => f.riskLevel === 'Yüksek').length}
                    color="red"
                    active={filterRisk.includes('Yüksek')}
                    onClick={() => toggleRiskFilter('Yüksek')}
                />
                <StatCard
                    title="Orta"
                    value={baseFindings.filter(f => f.riskLevel === 'Orta').length}
                    color="orange"
                    active={filterRisk.includes('Orta')}
                    onClick={() => toggleRiskFilter('Orta')}
                />
                {durumKarti('Taslak', [BULGU.TASLAK], 'neutral')}
                {durumKarti('Onay Bekleyen', ONAY_BEKLEYEN, 'warning')}
                {durumKarti('Takipte', TAKIPTEKI, 'info')}
                {durumKarti('Sonuçlanan', SONUCLANMIS, 'success')}
            </div>
        );
    };

    if (!user) return null;

    return (
        <>
            {/* Page Header */}
            <PageHeader title="Bulgular ve Aksiyonlar" subtitle="Tespitten kapanışa kadar bütün bulguların takibi" />
            <PageTabs sekmeler="bulgular" />

            {/* Stats Dashboard */}
            {renderStats()}

            {/* Standardized Toolbar */}
            <PageToolbar
                searchPlaceholder="Bulgu başlığı, kodu veya açıklamasında ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={() => loadData(false)}
                showAddButton={canCreate}
                onAddClick={() => {
                    setSelectedFinding(null);
                    setIsCreateModalOpen(true);
                }}
                addButtonText="Yeni Bulgu"
                showExportButton={true}
                onExportClick={() => { auditApi.exportToExcel(filteredFindings.map(f => ({
                    'Bulgu No': f.code, 'Bulgu Başlığı': f.title, Denetim: f.audit?.title ?? '', Birim: f.department ?? '', Risk: f.riskLevel, Durum: f.status,
                    'Termin Tarihi': f.dueDate ? formatDate(f.dueDate) : '', 'Sorumlu Müfettiş': (f.assignedUser as any)?.displayName ?? '',
                })), 'Bulgular'); }}
                filters={
                    <DataFilterPanel
                        data={findings}
                        onClear={() => {
                            setSearchTerm('');
                            setFilterRisk([]);
                            setFilterStatus([]);
                            setFilterAudit([]);
                            setFilterInspector([]);
                            setFilterYear([]);
                        }}
                        fields={[
                            {
                                id: 'audit',
                                label: 'Denetim',
                                accessor: 'auditId',
                                value: filterAudit,
                                onChange: setFilterAudit,
                                showSearch: true,
                                staticOptions: audits
                                    .map(a => ({ value: String(a.id), label: `${a.code || 'KOD-YOK'} - ${a.title}` }))
                            },
                            {
                                id: 'riskLevel',
                                label: 'Risk Seviyesi',
                                accessor: 'riskLevel' as const,
                                value: filterRisk,
                                onChange: setFilterRisk,
                                baseOptions: RISKLER.map(v => ({ value: v, label: v }))
                            },
                            {
                                id: 'status',
                                label: 'Durum',
                                accessor: 'status',
                                value: filterStatus,
                                onChange: setFilterStatus,
                                baseOptions: BULGU_DURUM_SECENEKLERI
                            },
                            { id: 'inspector', label: 'Sorumlu Müfettiş', accessor: 'assignedUserId', value: filterInspector, onChange: setFilterInspector, staticOptions: mufettisler },
                            { id: 'year', label: 'Yıl', accessor: 'created_at' as any, value: filterYear, onChange: setFilterYear, staticOptions: yillar }
                        ]}
                    />
                }
            />

            <FindingsTable
                findings={paginatedFindings}
                loading={loading}
                onView={handleView}
                onEdit={handleEditFinding}
                searchTerm={searchTerm}
                onClearFilters={() => {
                    setSearchTerm('');
                    setFilterRisk([]);
                    setFilterStatus([]);
                    setFilterAudit([]);
                    setFilterInspector([]);
                    setFilterYear([]);
                }}
            />

            {/* Pagination */}
            <Pagination
                currentPage={currentPage}
                totalItems={filteredFindings.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
            />

            {/* CREATE FINDING MODAL COMPONENT */}
            <CreateFindingModal
                isOpen={isCreateModalOpen}
                onClose={() => {
                    setIsCreateModalOpen(false);
                    setSelectedFinding(null);
                }}
                onSuccess={yenile}
                editFindingId={selectedFinding?.id}
                initialFinding={selectedFinding}
            />
            {/* DETAIL MODAL - Comprehensive Finding View */}
            <FindingDetailModal
                isOpen={isDetailModalOpen}
                onClose={() => setIsDetailModalOpen(false)}
                finding={selectedFinding}
                onDegisti={yenile}
                onEdit={(f) => { setIsDetailModalOpen(false); handleEditFinding(f); }}
            />
        </>
    );
}

export default function FindingsPage() {
    return (
        <Suspense fallback={<LoadingState message="Bulgular yükleniyor..." />}>
            <FindingsPageInner />
        </Suspense>
    );
}
