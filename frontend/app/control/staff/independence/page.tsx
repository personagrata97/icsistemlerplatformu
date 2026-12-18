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
import PersonCell from '@/components/ui/PersonCell';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import LoadingState from '@/components/ui/LoadingState';
import { ShieldCheck, CheckCircle2, AlertTriangle, Eye, Shield } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';

function ControlStaffIndependencePageContent() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<any>(null);
    const [declarations, setDeclarations] = useState<any[]>([]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const raw = await controlApi.getStaff();
            const list = Array.isArray(raw) ? raw : (raw?.items || []);
            const currentYear = new Date().getFullYear();

            const mapped = list.map((u: any) => {
                const decl = u.latestDeclaration;
                const status = !decl
                    ? 'Bekliyor'
                    : decl.hasConflict
                        ? 'İstisna Mevcut'
                        : 'Uyumlu';
                return {
                    id: u.id,
                    name: u.name || u.displayName || u.username || '-',
                    title: u.title || 'İç Kontrol Uzmanı',
                    department: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
                    period: decl?.period || `${currentYear} Yıllık`,
                    status,
                    exceptionText: decl?.conflictDetails || (decl ? 'Çıkar çatışması veya istisna beyan edilmemiştir.' : 'Henüz beyan kaydı bulunmamaktadır.'),
                    declaredAt: decl?.declaredAt || null,
                    declarationStatus: decl?.status || null,
                };
            });
            setDeclarations(mapped);
        } catch (err: any) {
            showToast(err?.message || 'Bağımsızlık beyanları yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredData = declarations.filter(s => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !(s.name || '').toLocaleLowerCase('tr-TR').includes(q) && !(s.department || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        if (statusFilter.length > 0 && !statusFilter.includes(s.status)) return false;
        return true;
    });

    const completedCount = declarations.filter(d => d.status !== 'Bekliyor').length;
    const completionPct = declarations.length > 0 ? Math.round((completedCount / declarations.length) * 100) : 0;

    return (
        <div className="space-y-6">
            <PageHeader title="Bağımsızlık Beyanları" subtitle="Yıllık tarafsızlık, çıkar çatışması ve bağımsızlık taahhütnamelerinin takibi" />
            <ControlStaffTabs />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kadro"
                    value={declarations.length}
                    icon={ShieldCheck}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Uyumlu Personel"
                    value={declarations.filter(d => d.status === 'Uyumlu').length}
                    icon={CheckCircle2}
                    color="emerald"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Uyumlu'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Uyumlu' ? [] : ['Uyumlu'])}
                />
                <StatCard
                    title="İstisna Bildirimi"
                    value={declarations.filter(d => d.status === 'İstisna Mevcut').length}
                    icon={AlertTriangle}
                    color="amber"
                    active={statusFilter.length === 1 && statusFilter[0] === 'İstisna Mevcut'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'İstisna Mevcut' ? [] : ['İstisna Mevcut'])}
                />
                <StatCard
                    title="Beyan Tamamlama Oranı"
                    value={`%${completionPct}`}
                    icon={Shield}
                    color="purple"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Bekliyor'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Bekliyor' ? [] : ['Bekliyor'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Personel adı veya birim ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={declarations}
                        onClear={() => setStatusFilter([])}
                        fields={[
                            {
                                id: 'status',
                                label: 'Uyum Durumu',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'Uyumlu', label: 'Uyumlu' },
                                    { value: 'İstisna Mevcut', label: 'İstisna Mevcut' },
                                    { value: 'Bekliyor', label: 'Bekliyor' },
                                ],
                            },
                        ]}
                    />
                }
            />

            {loading ? (
                <LoadingState message="Bağımsızlık beyanları yükleniyor..." />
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
                        { key: 'period', header: 'Beyan Dönemi', width: '130px', render: (row: any) => <span className="tabular-nums text-xs font-bold text-slate-800">{row.period}</span> },
                        { key: 'status', header: 'Uyum Durumu', width: '140px', render: (row: any) => <StatusBadge value={row.status} type="status" /> },
                        { key: 'declaredAt', header: 'Beyan Tarihi', width: '130px', render: (row: any) => <span className="text-xs text-slate-600 tabular-nums">{formatDate(row.declaredAt)}</span> },
                        { key: 'actions', header: 'İncele', width: '90px', render: (row: any) => (
                            <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setSelectedStaff(row)}>Beyan</Button>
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
                    title={`Bağımsızlık & Etik Beyan Detayı - ${selectedStaff.name}`}
                    size="lg"
                    footer={<ModalFooter onCancel={() => setSelectedStaff(null)} cancelText="Kapat" />}
                >
                    <div className="p-4 space-y-4 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <h4 className="font-bold text-slate-900">{selectedStaff.name} - {selectedStaff.title}</h4>
                            <div className="text-slate-500 font-medium mt-1"><UnitBadge name={selectedStaff.department} /></div>
                        </div>

                        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                            <h5 className="font-bold text-slate-900">1. Beyan Edilen Çıkar Çatışması / İstisna Durumu</h5>
                            <p className="text-slate-700 leading-relaxed font-medium">{selectedStaff.exceptionText}</p>
                        </div>

                        {selectedStaff.declaredAt ? (
                            <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl text-emerald-900 font-medium">
                                ✓ Personel, {selectedStaff.period} dönemine ait bağımsızlık beyanını {formatDate(selectedStaff.declaredAt)} tarihinde dijital olarak imzalamıştır.
                            </div>
                        ) : (
                            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 font-medium">
                                ! Bu personel için henüz güncel dönem bağımsızlık beyanı kaydedilmemiştir.
                            </div>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
}

export default function ControlStaffIndependencePage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'COMPLIANCE_ADMIN', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlStaffIndependencePageContent />
        </RequireRole>
    );
}
