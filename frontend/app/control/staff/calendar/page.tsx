'use client';
import { formatDate } from '@/lib/format-utils';
import UnitBadge from '@/components/ui/UnitBadge';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';

import React, { useState, useEffect, useCallback } from 'react';
import ControlStaffTabs from '@/components/control/ControlStaffTabs';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import PersonCell from '@/components/ui/PersonCell';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import LoadingState from '@/components/ui/LoadingState';
import { Calendar, Users, Eye, Clock } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';

function ControlStaffCalendarPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<any>(null);
    const [staffCapacity, setStaffCapacity] = useState<any[]>([]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [staffRes, testsRes] = await Promise.all([
                controlApi.getStaff().catch(() => []),
                controlApi.getTests(undefined, { page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
            ]);
            const staffList = Array.isArray(staffRes) ? staffRes : (staffRes?.items || []);
            const testsList = Array.isArray(testsRes) ? testsRes : (testsRes?.items || []);
            const now = new Date();

            const mapped = staffList.map((u: any) => {
                const leaves = Array.isArray(u.leaves) ? u.leaves : [];
                const activeLeave = leaves.find((l: any) => {
                    const s = new Date(l.startDate);
                    const e = new Date(l.endDate);
                    return !isNaN(s.getTime()) && !isNaN(e.getTime()) && now >= s && now <= e;
                });
                const upcomingLeave = leaves.find((l: any) => new Date(l.startDate) >= now);
                const userTests = testsList.filter((t: any) => t.testerId === u.id || t.testerName === u.name);
                const capacityRate = Math.min(100, Math.round((userTests.length / 5) * 100));
                const plannedLeaveText = upcomingLeave
                    ? `${formatDate(upcomingLeave.startDate)} - ${formatDate(upcomingLeave.endDate)}`
                    : '-';

                return {
                    id: u.id,
                    name: u.name || u.displayName || u.username || '-',
                    title: u.title || 'İç Kontrol Uzmanı',
                    department: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                    status: activeLeave ? 'İzinli' : (u.isActive === false ? 'Pasif' : 'Aktif'),
                    capacityRate,
                    activeTests: userTests.length,
                    plannedLeave: plannedLeaveText,
                    leaves,
                    tests: userTests,
                };
            });
            setStaffCapacity(mapped);
        } catch (err: any) {
            showToast(err?.message || 'Çalışma takvimi yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredData = staffCapacity.filter(s => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !(s.name || '').toLocaleLowerCase('tr-TR').includes(q) && !(s.department || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (statusFilter.length > 0 && !statusFilter.includes(s.status)) return false;
        return true;
    });

    const avgCapacity = staffCapacity.length > 0
        ? Math.round(staffCapacity.reduce((acc, s) => acc + s.capacityRate, 0) / staffCapacity.length)
        : 0;
    const activeTestersCount = staffCapacity.filter(s => s.activeTests > 0).length;
    const plannedLeavesCount = staffCapacity.filter(s => s.plannedLeave !== '-').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Çalışma Takvimi" subtitle="İç kontrol ekibinin dönemsel saha çalışması ve izin takvimi" />
            <ControlStaffTabs />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kadro"
                    value={staffCapacity.length}
                    icon={Users}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard title="Ort. Kapasite Kullanımı" value={`%${avgCapacity}`} icon={Clock} color="emerald" />
                <StatCard title="Aktif Test Yürüten" value={activeTestersCount} icon={Calendar} color="purple" />
                <StatCard
                    title="Planlanan İzinler"
                    value={plannedLeavesCount}
                    icon={Calendar}
                    color="amber"
                    active={statusFilter.length === 1 && statusFilter[0] === 'İzinli'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'İzinli' ? [] : ['İzinli'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Personel adı veya birim ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={staffCapacity}
                        onClear={() => setStatusFilter([])}
                        fields={[
                            {
                                id: 'status',
                                label: 'Durum',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'Aktif', label: 'Aktif' },
                                    { value: 'İzinli', label: 'İzinli' },
                                    { value: 'Pasif', label: 'Pasif' },
                                ],
                            },
                        ]}
                    />
                }
            />

            {loading ? (
                <LoadingState message="İç kontrol çalışma takvimi yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'name', header: 'Personel', sortable: true, render: (row: any) => (
                            <div className="flex items-center gap-3">
                                <PersonCell name={row.name} size="md"/>
                                <div>
                                    <div className="font-bold text-slate-900 text-xs">{row.name}</div>
                                    <div className="text-[11px] text-slate-500">{row.title}</div>
                                </div>
                            </div>
                        ) },
                        { key: 'department', header: 'Birim', render: (row: any) => <span className="text-xs font-semibold text-slate-700"><UnitBadge name={row.department} /></span> },
                        { key: 'status', header: 'Durum', width: '110px', render: (row: any) => <StatusBadge value={row.status} type="status" /> },
                        { key: 'capacityRate', header: 'Doluluk Oranı', width: '160px', render: (row: any) => (
                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-bold">
                                    <span>%{row.capacityRate}</span>
                                </div>
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                    <div className={`h-full ${row.capacityRate > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${row.capacityRate}%` }} />
                                </div>
                            </div>
                        ) },
                        { key: 'activeTests', header: 'Aktif Test', width: '100px', render: (row: any) => <span className="tabular-nums text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">{row.activeTests} Test</span> },
                        { key: 'plannedLeave', header: 'Planlı İzin', width: '160px', render: (row: any) => <span className="text-xs font-medium text-slate-600">{row.plannedLeave}</span> },
                        { key: 'actions', header: 'İşlem', width: '100px', render: (row: any) => (
                            <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setSelectedStaff(row)}>
                                Takvim
                            </Button>
                        ) }
                    ]}
                    data={filteredData}
                    searchTerm={searchTerm}
                    onClearFilters={() => { setSearchTerm(''); setStatusFilter([]); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}

            {selectedStaff && (
                <Modal
                    isOpen={!!selectedStaff}
                    onClose={() => setSelectedStaff(null)}
                    title={`Kapasite & İzin Takvimi - ${selectedStaff.name}`}
                    size="lg"
                    footer={<ModalFooter onCancel={() => setSelectedStaff(null)} cancelText="Kapat" />}
                >
                    <div className="p-4 space-y-4 text-xs">
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center">
                            <div>
                                <div className="font-bold text-slate-900 text-sm">{selectedStaff.name}</div>
                                <div className="text-slate-500">{selectedStaff.title} • {selectedStaff.department}</div>
                            </div>
                            <StatusBadge value={selectedStaff.status} type="status" />
                        </div>

                        <div className="space-y-2">
                            <h4 className="font-bold text-slate-700">Kayıtlı İzin Planları ({selectedStaff.leaves?.length || 0})</h4>
                            {!selectedStaff.leaves || selectedStaff.leaves.length === 0 ? (
                                <p className="text-slate-400 italic py-2">Kayıtlı izin planı bulunmamaktadır.</p>
                            ) : selectedStaff.leaves.map((l: any) => (
                                <div key={l.id} className="p-2.5 bg-white border border-slate-200 rounded-lg flex justify-between items-center">
                                    <div>
                                        <span className="font-semibold text-slate-800">{l.type}</span>
                                        <span className="text-slate-500 ml-2">
                                            {formatDate(l.startDate)} - {formatDate(l.endDate)}
                                        </span>
                                    </div>
                                    <StatusBadge value={l.status} type="status" />
                                </div>
                            ))}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

export default function ControlStaffCalendarPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlStaffCalendarPageContent />
        </RequireRole>
    );
}
