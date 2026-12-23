'use client';
import RequireRole from '@/components/auth/RequireRole';


import React, { useState, useEffect } from 'react';
import PageTabs from '@/components/shared/PageTabs';
import PageHeader from '@/components/ui/PageHeader';
import DateDisplay from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { buildFilterOptions } from '@/lib/filter-utils';
import CustomSelect from '@/components/ui/CustomSelect';
import { getPhotoUrl } from '@/lib/audit-utils';
import { Shield } from 'lucide-react';
import { auditApi } from '@/lib/audit-api';
import LoadingState from '@/components/ui/LoadingState';

function IndependencePageContent() {
    const [loading, setLoading] = useState(true);
    const [staffList, setStaffList] = useState<any[]>([]);
    const [declarations, setDeclarations] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [periodFilter, setPeriodFilter] = useState<string>('');
    const [selectedStaffFilter, setSelectedStaffFilter] = useState<string[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedStaff, setSelectedStaff] = useState<any>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [staffData, declData] = await Promise.all([
                auditApi.getStaff(),
                auditApi.getIndependenceDeclarations().catch(() => [])
            ]);
            setStaffList(staffData?.items || (Array.isArray(staffData) ? staffData : []));
            const rawDecls = (declData as any)?.items || (Array.isArray(declData) ? declData : []);
            setDeclarations(rawDecls);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const columns = [
        {
            key: 'name',
            header: 'Personel',
            type: 'user',
            align: 'left' as const,
            sortable: true
        },
        {
            key: 'period',
            header: 'Beyan Dönemi',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <div className="font-bold text-slate-700">{row.period || '2026 Yılı'}</div>
            )
        },
        {
            key: 'status',
            header: 'İmza Durumu',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <div className="flex justify-center">
                    <StatusBadge 
                        value={row.hasSigned ? 'Tamamlandı' : 'Bekliyor'} 
                    />
                </div>
            )
        },
        {
            key: 'date',
            header: 'İmza Tarihi',
            type: 'date',
            align: 'center' as const,
            sortable: true
        },
        {
            key: 'conflict',
            header: 'Çıkar Çatışması Bildirimi',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <Badge variant={row.conflict === 'Yok' ? 'secondary' : 'danger'} size="sm">
                    {row.conflict}
                </Badge>
            )
        },
        {
            key: 'actions',
            header: 'İşlemler',
            align: 'center' as const,
            render: (row: any) => (
                <TableActions items={[
                    { 
                        label: 'Beyanı Görüntüle', 
                        icon: Shield, 
                        onClick: () => {
                            setSelectedStaff(row);
                            setModalOpen(true);
                        } 
                    }
                ]} />
            )
        }
    ];

    const enrichedList = staffList.map(s => {
        const staffDecl = declarations.find((d: any) =>
            String(d.userId) === String(s.id) ||
            (d.user?.displayName && s.name && d.user.displayName.toLowerCase() === s.name.toLowerCase())
        );
        const hasConflict = staffDecl
            ? Boolean(staffDecl.hasConflict || staffDecl.hasFinancialLink || staffDecl.hasFamilyLink || staffDecl.hasPreviousRole || staffDecl.hasOtherIssue || staffDecl.status === 'Sorun Var')
            : false;
        const hasSigned = staffDecl ? Boolean(staffDecl.status === 'Onaylandı') : false;

        return {
            ...s,
            declarationId: staffDecl?.id,
            date: staffDecl?.declaredAt || staffDecl?.created_at || null,
            period: staffDecl?.year ? `${staffDecl.year} Yılı` : `${new Date().getFullYear()} Yılı`,
            conflict: hasConflict ? 'İnceleniyor' : (staffDecl ? 'Yok' : 'Beyan Yok'),
            hasSigned: hasSigned,
            hasConflict: hasConflict,
            conflictDetails: staffDecl?.conflictDetails || staffDecl?.financialDetails || staffDecl?.familyDetails || ''
        };
    });

    const signedCount = enrichedList.filter(s => s.hasSigned).length;
    const conflictCount = enrichedList.filter(s => s.hasConflict).length;
    const complianceRate = enrichedList.length > 0 ? Math.round((signedCount / enrichedList.length) * 100) : 100;

    const filteredList = enrichedList.filter(s => {
        if (!s.name?.toLowerCase().includes(searchTerm.toLowerCase())) return false;
        if (statusFilter === 'signed' && !s.hasSigned) return false;
        if (statusFilter === 'conflict' && s.conflict === 'Yok') return false;
        if (periodFilter && s.period !== periodFilter) return false;
        if (selectedStaffFilter.length > 0 && !selectedStaffFilter.includes(s.id)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="denetimEkibi" />
            <PageHeader title="Bağımsızlık Beyanları" subtitle="Yıllık bağımsızlık beyanları, etik taahhütler ve çıkar çatışması bildirimleri" />
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard 
                    title="İmzalanan Beyanlar" 
                    value={signedCount.toString()} 
                    entityType="WORKPAPER"
                    tone="success"
                    subtext="2026 Yılı Dönemi" 
                    active={statusFilter === 'signed'}
                    onClick={() => setStatusFilter('signed')}
                />
                <StatCard 
                    title="Çıkar Çatışması Bildirimi" 
                    value={conflictCount.toString()} 
                    entityType="RISK"
                    tone="critical"
                    subtext="İncelenmesi gerekenler" 
                    active={statusFilter === 'conflict'}
                    onClick={() => setStatusFilter('conflict')}
                />
                <StatCard 
                    title="Uyum Oranı" 
                    value={`%${complianceRate}`} 
                    entityType="METRIC"
                    tone="info"
                    subtext="Kurum geneli beyan oranı" 
                    active={!statusFilter}
                    onClick={() => setStatusFilter('')}
                />
            </div>

            <div className="bg-gradient-to-r from-rose-50 to-red-50 border border-rose-100 p-4 rounded-2xl flex items-start gap-4 mb-2 shadow-sm">
                <div className="bg-rose-100 p-2.5 rounded-xl text-rose-600 shrink-0 mt-0.5 shadow-inner">
                    <Shield size={24} />
                </div>
                <div className="w-full">
                    <h4 className="font-bold text-rose-900 text-sm mb-1">
                        Bağımsızlık ve Etik Beyanı İzleme
                    </h4>
                    <p className="text-sm text-rose-800/80 leading-relaxed max-w-none">
                        Tüm denetim personelinin her yıl periyodik olarak bağımsızlık, tarafsızlık ve mesleki etik ilkelerine uyum beyanlarını elektronik ortamda yenilemesi gerekmektedir. Potansiyel çıkar çatışması bildirimleri sistem tarafından otomatik olarak risk havuzuna aktarılır ve ilgili personelin denetim planlamasındaki görevlendirmeleri bu kısıtlar çerçevesinde yönetilir.
                    </p>
                </div>
            </div>

            <PageToolbar
                searchPlaceholder="Personel ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                showExportButton={true}
                onExportClick={() => {
                    const rows = filteredList.map((s: any) => ({
                        'Ad Soyad': s.name || s.displayName || '-',
                        'Ünvan': s.title || '-',
                        'Beyan Dönemi': s.period || `${new Date().getFullYear()} Yılı`,
                        'İmza Durumu': s.hasSigned ? 'Tamamlandı' : 'Bekliyor',
                        'İmza Tarihi': s.date ? new Date(s.date).toLocaleDateString('tr-TR') : '-',
                        'Çıkar Çatışması Bildirimi': s.conflict || '-',
                        'Bildirim Detayı': s.conflictDetails || '-',
                    }));
                    auditApi.exportToExcel(rows, 'Bağımsızlık Beyanları');
                }}
                filters={
                    <DataFilterPanel
                        data={declarations}
                        onClear={() => {
                            setStatusFilter('');
                            setSelectedStaffFilter([]);
                            setPeriodFilter('');
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'period',
                                label: 'Beyan Dönemi',
                                placeholder: 'Tüm Dönemler',
                                isMulti: false,
                                accessor: (d: any) => d.period || (d.year ? `${d.year} Yılı` : ''),
                                value: periodFilter ? [periodFilter] : [],
                                onChange: (vals) => setPeriodFilter(vals[0] || ''),
                                baseOptions: [
                                    { value: '2026 Yılı', label: '2026 Yılı' },
                                    { value: '2025 Yılı', label: '2025 Yılı' }
                                ]
                            },
                            {
                                id: 'staff',
                                label: 'Personel Filtresi',
                                placeholder: 'Personel seçiniz...',
                                showSearch: true,
                                accessor: 'userId',
                                value: selectedStaffFilter,
                                onChange: setSelectedStaffFilter,
                                staticOptions: staffList.map(s => ({ value: s.id, label: s.name }))
                            },
                            {
                                id: 'status',
                                label: 'Durum Filtresi',
                                placeholder: 'Tüm Kayıtlar',
                                isMulti: false,
                                accessor: 'status',
                                value: statusFilter ? [statusFilter] : [],
                                onChange: (vals) => setStatusFilter((vals[0] || '') as any),
                                staticOptions: [
                                    { value: 'signed', label: 'İmzalandı' },
                                    { value: 'conflict', label: 'Çıkar Çatışması (Riskli)' }
                                ]
                            }
                        ]}
                    />
                }
            />

            <DataTable
                columns={columns}
                data={filteredList}
                loading={loading}
                rowKey="id"
                paginated={true}
                itemsPerPage={10}
                searchTerm={searchTerm}
                onClearFilters={() => {
                    setSearchTerm('');
                    setStatusFilter('');
                    setSelectedStaffFilter([]);
                    setPeriodFilter('');
                }}
                className="mt-4 shadow-sm border border-gray-100"
            />

            <Modal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                title={
                    <div className="flex items-center gap-2">
                        <Shield className="text-rose-500" size={22} />
                        <span>{selectedStaff?.name || ''} - Bağımsızlık ve Etik Beyanı</span>
                    </div>
                }
                size="md"
                footer={
                    <div className="flex justify-end w-full">
                        <Button variant="secondary" onClick={() => setModalOpen(false)}>Kapat</Button>
                    </div>
                }
            >
                {selectedStaff && (
                    <div className="space-y-4 py-2">
                        <div className={`flex justify-between items-center p-4 rounded-xl border ${selectedStaff.hasSigned ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}>
                            <div>
                                <div className="text-sm font-medium mb-1">Durum</div>
                                <div className={`text-lg font-bold ${selectedStaff.hasSigned ? 'text-emerald-700' : 'text-rose-700'}`}>
                                    {selectedStaff.hasSigned ? 'İmzalandı' : 'Bekliyor / Eksik'}
                                </div>
                            </div>
                            <Shield size={32} className={selectedStaff.hasSigned ? 'text-emerald-200' : 'text-rose-200'} />
                        </div>
                        
                        <div className="space-y-3">
                            <h4 className="font-bold text-slate-700 text-sm border-b pb-2">Beyan Detayları</h4>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-3 bg-white border border-slate-100 rounded-lg shadow-sm">
                                    <div className="text-xs text-slate-500 font-medium mb-1">Dönem</div>
                                    <div className="font-bold text-slate-700">{selectedStaff.period || '2026 Yılı'}</div>
                                </div>
                                <div className="p-3 bg-white border border-slate-100 rounded-lg shadow-sm">
                                    <div className="text-xs text-slate-500 font-medium mb-1">İmza Tarihi</div>
                                    <DateDisplay value={selectedStaff.date} className="font-bold text-slate-700" />
                                </div>
                            </div>
                            <div className="p-3 bg-white border border-slate-100 rounded-lg shadow-sm">
                                <div className="text-xs text-slate-500 font-medium mb-1">Çıkar Çatışması Bildirimi</div>
                                <div className="font-bold text-slate-700">{selectedStaff.conflict || 'Yok'}</div>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}


export default function IndependencePage() {
    return (
        <RequireRole allowedRoles={['GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <IndependencePageContent />
        </RequireRole>
    );
}
