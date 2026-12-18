'use client';
import UnitBadge from '@/components/ui/UnitBadge';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';

import React, { useState, useEffect, useCallback } from 'react';
import ControlStaffTabs from '@/components/control/ControlStaffTabs';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import PersonCell from '@/components/ui/PersonCell';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import LoadingState from '@/components/ui/LoadingState';
import { Clock, Users, CheckCircle2, AlertTriangle, Eye } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';

function ControlStaffTimesheetPageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<any>(null);
    const [timesheetData, setTimesheetData] = useState<any[]>([]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await controlApi.getTimesheets();
            setTimesheetData(Array.isArray(raw) ? raw : []);
        } catch (err: any) {
            showToast(err?.message || 'Zaman çizelgesi verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredData = timesheetData.filter(s => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !String(s.name || '').toLocaleLowerCase('tr-TR').includes(q) && !String(s.department || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (statusFilter.length > 0 && !statusFilter.includes(s.status)) return false;
        return true;
    });

    const totalHours = Math.round(timesheetData.reduce((acc, s) => acc + Number(s.totalHours || 0), 0) * 10) / 10;
    const controlHours = Math.round(timesheetData.reduce((acc, s) => acc + Number(s.controlHours || 0), 0) * 10) / 10;
    const adminHours = Math.round(timesheetData.reduce((acc, s) => acc + Number(s.adminHours || 0), 0) * 10) / 10;
    const pendingCount = timesheetData.filter(s => s.status === 'Onay Bekliyor').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Zaman Çizelgesi (Timesheet)" subtitle="İç kontrol faaliyetleri ve saha testleri için gerçekleşen çalışma süreleri" />
            <ControlStaffTabs />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Girilen Efor"
                    value={`${totalHours.toLocaleString('tr-TR')} Saat`}
                    icon={Clock}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard title="Kontrol & Saha Eforu" value={`${controlHours.toLocaleString('tr-TR')} Saat`} icon={CheckCircle2} color="emerald" />
                <StatCard title="İdari / Eğitim Eforu" value={`${adminHours.toLocaleString('tr-TR')} Saat`} icon={Users} color="purple" />
                <StatCard
                    title="Onay Bekleyenler"
                    value={pendingCount}
                    icon={AlertTriangle}
                    color="amber"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Onay Bekliyor'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Onay Bekliyor' ? [] : ['Onay Bekliyor'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Personel veya birim ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={timesheetData}
                        onClear={() => setStatusFilter([])}
                        fields={[
                            {
                                id: 'status',
                                label: 'Onay Durumu',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'Onaylandı', label: 'Onaylandı' },
                                    { value: 'Onay Bekliyor', label: 'Onay Bekliyor' },
                                    { value: 'Gönderildi', label: 'Gönderildi' },
                                    { value: 'Kayıt Yok', label: 'Kayıt Yok' },
                                ],
                            },
                        ]}
                    />
                }
            />

            {loading ? (
                <LoadingState message="Zaman çizelgesi verileri yükleniyor..." />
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
                        { key: 'totalHours', header: 'Toplam Efor', width: '120px', render: (row: any) => <span className="tabular-nums text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded">{row.totalHours} Saat</span> },
                        { key: 'controlHours', header: 'Kontrol & Saha', width: '120px', render: (row: any) => <span className="tabular-nums text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">{row.controlHours} Saat</span> },
                        { key: 'adminHours', header: 'İdari / Eğitim', width: '120px', render: (row: any) => <span className="tabular-nums text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">{row.adminHours} Saat</span> },
                        { key: 'testCount', header: 'Aylık Test', width: '100px', render: (row: any) => <span className="tabular-nums text-xs font-semibold text-slate-700">{row.testCount || 0} Test</span> },
                        { key: 'status', header: 'Durum', width: '120px', render: (row: any) => <StatusBadge value={row.status} type="status" /> },
                        { key: 'actions', header: 'İncele', width: '90px', render: (row: any) => (
                            <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setSelectedStaff(row)}>Detay</Button>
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
                    title={`Efor & Zaman Detayı - ${selectedStaff.name}`}
                    size="lg"
                    footer={<ModalFooter onCancel={() => setSelectedStaff(null)} cancelText="Kapat" />}
                >
                    <div className="p-4 space-y-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <h4 className="font-bold text-slate-900">{selectedStaff.name} - {selectedStaff.title}</h4>
                            <div className="text-slate-500 font-medium mt-1"><UnitBadge name={selectedStaff.department} /></div>
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-center">
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                                <span className="text-blue-800 font-bold block">Kontrol & Saha Eforu</span>
                                <span className="text-xl font-bold text-blue-900">{selectedStaff.controlHours} Saat</span>
                            </div>
                            <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl">
                                <span className="text-purple-800 font-bold block">İdari / Eğitim Eforu</span>
                                <span className="text-xl font-bold text-purple-900">{selectedStaff.adminHours} Saat</span>
                            </div>
                            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                                <span className="text-emerald-800 font-bold block">Son 30 Gün Test</span>
                                <span className="text-xl font-bold text-emerald-900">{selectedStaff.testCount || 0} Test</span>
                            </div>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

export default function ControlStaffTimesheetPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlStaffTimesheetPageContent />
        </RequireRole>
    );
}
