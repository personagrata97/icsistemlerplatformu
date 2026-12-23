'use client';
import RequireRole from '@/components/auth/RequireRole';


import React, { useState, useEffect } from 'react';
import PageTabs from '@/components/shared/PageTabs';
import PageHeader from '@/components/ui/PageHeader';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import CustomSelect from '@/components/ui/CustomSelect';
import { getPhotoUrl } from '@/lib/audit-utils';
import { Clock } from 'lucide-react';
import { auditApi } from '@/lib/audit-api';

function TimesheetPageContent() {
    const [loading, setLoading] = useState(true);
    const [staffList, setStaffList] = useState<any[]>([]);
    const [timesheetSummaries, setTimesheetSummaries] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedStaffFilter, setSelectedStaffFilter] = useState<string[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedStaff, setSelectedStaff] = useState<any>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [staffData, summaryData] = await Promise.all([
                auditApi.getStaff(),
                auditApi.getStaffTimesheetSummary().catch(() => [])
            ]);
            setStaffList(staffData?.items || (Array.isArray(staffData) ? staffData : []));
            setTimesheetSummaries(Array.isArray(summaryData) ? summaryData : []);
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
            key: 'totalHours',
            header: 'Aylık Gerçekleşen Efor',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <Badge variant="gray" className="font-bold text-slate-700">{row.totalHours || 0} Saat</Badge>
            )
        },
        {
            key: 'auditHours',
            header: 'Denetim Görevleri',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <Badge variant="primary" size="sm">{row.auditHours || 0} Saat</Badge>
            )
        },
        {
            key: 'adminHours',
            header: 'İdari / Eğitim',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <Badge variant="secondary" size="sm">{row.adminHours || 0} Saat</Badge>
            )
        },
        {
            key: 'status',
            header: 'Çizelge Durumu',
            align: 'center' as const,
            sortable: true,
            render: (row: any) => (
                <div className="flex justify-center">
                    <StatusBadge 
                        value={row.status === 'Onaylandı' ? 'Tamamlandı' : 'Bekliyor'} 
                    />
                </div>
            )
        },
        {
            key: 'actions',
            header: 'İşlemler',
            align: 'center' as const,
            render: (row: any) => (
                <TableActions items={[
                    { 
                        label: 'Çizelge Detayı', 
                        icon: Clock, 
                        onClick: () => {
                            setSelectedStaff(row);
                            setModalOpen(true);
                        } 
                    }
                ]} />
            )
        }
    ];

    const summaryByUserId = new Map<string, any>(
        timesheetSummaries.map((item: any) => [String(item.userId), item])
    );

    const enrichedList = staffList.map(s => {
        const match = summaryByUserId.get(String(s.userId || s.id));
        const totalHours = match ? Math.round(match.totalHours * 10) / 10 : 0;
        const auditHours = match ? Math.round(match.auditHours * 10) / 10 : 0;
        const adminHours = match ? Math.round(match.adminHours * 10) / 10 : 0;
        return {
            ...s,
            name: s.name || s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.username || '-',
            totalHours,
            auditHours,
            adminHours,
            status: match?.status || 'Kayıt Yok',
            timesheetStatus: match?.timesheetStatus || 'draft',
            entries: match?.entries || []
        };
    });

    const totalAllHours = Math.round(enrichedList.reduce((acc, s) => acc + (s.totalHours || 0), 0) * 10) / 10;
    const totalAuditHours = Math.round(enrichedList.reduce((acc, s) => acc + (s.auditHours || 0), 0) * 10) / 10;
    const totalAdminHours = Math.round(enrichedList.reduce((acc, s) => acc + (s.adminHours || 0), 0) * 10) / 10;
    const auditSharePct = totalAllHours > 0 ? Math.round((totalAuditHours / totalAllHours) * 100) : 0;

    const filteredList = enrichedList.filter(s => {
        if (!s.name?.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'))) return false;
        if (statusFilter.length > 0 && !statusFilter.includes(s.timesheetStatus)) return false;
        if (selectedStaffFilter.length > 0 && !selectedStaffFilter.includes(String(s.id))) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="denetimEkibi" />
            <PageHeader title="Efor ve Zaman İzleme" subtitle="Aylık denetim eforları, gerçekleşen çalışma saatleri ve idari izinler" />
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard 
                    title="Toplam Gerçekleşen Efor" 
                    value={`${totalAllHours.toLocaleString('tr-TR')} Saat`} 
                    entityType="METRIC"
                    tone="info"
                    subtext="Son 30 günlük toplam çalışma" 
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard 
                    title="Denetim Görevleri" 
                    value={`${totalAuditHours.toLocaleString('tr-TR')} Saat`} 
                    entityType="ACTIVITY"
                    tone="success"
                    subtext={`%${auditSharePct} Görev Dağılımı`} 
                    active={statusFilter.length === 1 && statusFilter[0] === 'approved'}
                    onClick={() => setStatusFilter(['approved'])}
                />
                <StatCard 
                    title="İdari / Diğer" 
                    value={`${totalAdminHours.toLocaleString('tr-TR')} Saat`} 
                    entityType="WORKPAPER"
                    tone="warning"
                    subtext="Eğitim, toplantı ve idari" 
                    active={statusFilter.length === 1 && statusFilter[0] === 'pending'}
                    onClick={() => setStatusFilter(['pending'])}
                />
            </div>

            <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 p-4 rounded-2xl flex items-start gap-4 mb-2 shadow-sm">
                <div className="bg-indigo-100 p-2.5 rounded-xl text-indigo-600 shrink-0 mt-0.5 shadow-inner">
                    <Clock size={24} />
                </div>
                <div className="w-full">
                    <h4 className="font-bold text-indigo-900 text-sm mb-1">
                        Aylık Efor İzleme ve Faturalandırma
                    </h4>
                    <p className="text-sm text-indigo-800/80 leading-relaxed max-w-none">
                        Bu ekranda personelin ay içindeki çalışmaları <strong>Denetim</strong> ve <strong>İdari/Eğitim</strong> olarak ayrıştırılmaktadır. Sistem, her personelin günlük çalışma saatlerini (Timesheet) toplar ve onay durumlarını yansıtır. <em>Metrik kartlarına tıklayarak odaklanmak istediğiniz efor türünü veya onay durumunu filtreleyebilirsiniz.</em>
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
                        'Aylık Gerçekleşen Efor (Saat)': s.totalHours ?? 0,
                        'Denetim Görevleri (Saat)': s.auditHours ?? 0,
                        'İdari / Eğitim (Saat)': s.adminHours ?? 0,
                        'Çizelge Durumu': s.status === 'Onaylandı' ? 'Tamamlandı' : (s.status || 'Bekliyor'),
                    }));
                    auditApi.exportToExcel(rows, 'Efor ve Zaman İzleme Raporu');
                }}
                filters={
                    <DataFilterPanel
                        data={enrichedList}
                        onClear={() => {
                            setStatusFilter([]);
                            setSelectedStaffFilter([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'staff',
                                label: 'Personel Filtresi',
                                accessor: (s) => String(s.id),
                                labelMap: Object.fromEntries(staffList.map(s => [String(s.id), s.name])),
                                placeholder: 'Personel seçiniz...',
                                value: selectedStaffFilter,
                                onChange: setSelectedStaffFilter,
                            },
                            {
                                id: 'timesheetStatus',
                                label: 'Efor Durumu',
                                accessor: 'timesheetStatus',
                                baseOptions: [
                                    { value: 'approved', label: 'Onaylandı' },
                                    { value: 'pending', label: 'Onay Bekliyor' },
                                    { value: 'submitted', label: 'Gönderildi' },
                                ],
                                labelMap: {
                                    approved: 'Onaylandı',
                                    pending: 'Onay Bekliyor',
                                    submitted: 'Gönderildi',
                                },
                                value: statusFilter,
                                onChange: setStatusFilter,
                            },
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
                hasActiveFilters={statusFilter.length > 0 || selectedStaffFilter.length > 0}
                onClearFilters={() => {
                    setSearchTerm('');
                    setStatusFilter([]);
                    setSelectedStaffFilter([]);
                }}
                className="mt-4 shadow-sm border border-gray-100"
            />

            <Modal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                title={
                    <div className="flex items-center gap-2">
                        <Clock className="text-indigo-500" size={22} />
                        <span>{selectedStaff?.name || ''} - Çizelge Detayı</span>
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
                        <div className="flex justify-between items-center bg-indigo-50/50 p-4 rounded-xl border border-indigo-100">
                            <div>
                                <div className="text-sm text-slate-500 font-medium mb-0.5">Aylık Toplam Efor</div>
                                <div className="text-2xl font-bold text-indigo-700">{selectedStaff.totalHours || 0} Saat</div>
                            </div>
                            <Clock size={32} className="text-indigo-200" />
                        </div>
                        
                        <div className="space-y-3">
                            <h4 className="font-bold text-slate-700 text-sm border-b pb-2">Efor Dağılımı</h4>
                            <div className="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg shadow-sm">
                                <span className="font-semibold text-slate-600">Denetim Görevleri</span>
                                <Badge variant="primary">{selectedStaff.auditHours || 0} Saat</Badge>
                            </div>
                            <div className="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg shadow-sm">
                                <span className="font-semibold text-slate-600">İdari ve Eğitim</span>
                                <Badge variant="secondary">{selectedStaff.adminHours || 0} Saat</Badge>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}


export default function TimesheetPage() {
    return (
        <RequireRole allowedRoles={['GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <TimesheetPageContent />
        </RequireRole>
    );
}
