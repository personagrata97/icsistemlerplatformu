'use client';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Modal from '@/components/ui/Modal';
import LoadingState from '@/components/ui/LoadingState';
import Pagination from '@/components/ui/Pagination';
import StructuredText from '@/components/ui/StructuredText';
import { AlertOctagon, CheckCircle2, Clock, Plus, Eye, Sliders, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import { formatDate } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function ControlDeficienciesSection() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [quickFilter, setQuickFilter] = useState<'ALL' | 'ACTIVE' | 'CLOSED' | 'HIGH'>('ALL');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [deficienciesList, setDeficienciesList] = useState<any[]>([]);
    const [selectedDeficiency, setSelectedDeficiency] = useState<any>(null);
    const [actionPlanInput, setActionPlanInput] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [total, setTotal] = useState(0);

    const loadDeficiencies = async () => {
        setLoading(true);
        try {
            const data = await controlApi.getDeficiencies({ page: 1, pageSize: 500 });
            setDeficienciesList(data.items || (Array.isArray(data) ? data : []));
            setTotal(data.total || 0);
        } catch (error) {
            console.error('Kontrol eksiklikleri yükleme hatası:', error);
            showToast(getUserErrorMessage(error, 'Kontrol eksiklikleri yüklenirken hata oluştu'), 'error');
            setDeficienciesList([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDeficiencies();
    }, []);

    const handleUpdateStatus = async (status: string) => {
        if (!selectedDeficiency) return;
        setSubmitting(true);
        try {
            await controlApi.updateDeficiencyStatus(selectedDeficiency.id, status, actionPlanInput);
            showToast(`Kontrol eksikliği durumu (${status}) güncellendi`, 'success');
            setSelectedDeficiency(null);
            setActionPlanInput('');
            await loadDeficiencies();
        } catch (error) {
            console.error('Güncelleme hatası:', error);
            showToast(getUserErrorMessage(error, 'İşlem başarısız'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const filteredDeficiencies = deficienciesList.filter((d: any) => {
        const title = d.title || d.description || '';
        const code = d.code || d.id || '';
        const unit = d.responsibleUnit || d.control?.department || '';
        const query = searchTerm.toLowerCase();

        const matchesSearch = title.toLowerCase().includes(query) ||
            code.toLowerCase().includes(query) ||
            unit.toLowerCase().includes(query);

        if (!matchesSearch) return false;
        if (quickFilter === 'ACTIVE') return d.status !== 'Kapalı';
        if (quickFilter === 'CLOSED') return d.status === 'Kapalı';
        if (quickFilter === 'HIGH') return d.severity === 'Yüksek' || d.severity === 'Kritik';
        return true;
    });

    const activeDeficiencies = deficienciesList.filter((d: any) => d.status !== 'Kapalı');
    const closedDeficiencies = deficienciesList.filter((d: any) => d.status === 'Kapalı');

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam Kontrol Eksikliği"
                    value={deficienciesList.length}
                    icon={AlertOctagon}
                    color="red"
                    active={quickFilter === 'ALL'}
                    onClick={() => setQuickFilter('ALL')}
                />
                <StatCard
                    title="Aksiyondaki Eksiklikler"
                    value={activeDeficiencies.length}
                    icon={Clock}
                    color="amber"
                    active={quickFilter === 'ACTIVE'}
                    onClick={() => setQuickFilter(quickFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
                />
                <StatCard
                    title="Kapatılan Eksiklikler"
                    value={closedDeficiencies.length}
                    icon={CheckCircle2}
                    color="emerald"
                    active={quickFilter === 'CLOSED'}
                    onClick={() => setQuickFilter(quickFilter === 'CLOSED' ? 'ALL' : 'CLOSED')}
                />
                <StatCard
                    title="Kritik/Yüksek Eksiklikler"
                    value={deficienciesList.filter((d: any) => d.severity === 'Yüksek' || d.severity === 'Kritik').length}
                    icon={Sliders}
                    color="purple"
                    active={quickFilter === 'HIGH'}
                    onClick={() => setQuickFilter(quickFilter === 'HIGH' ? 'ALL' : 'HIGH')}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Eksiklik tanımı veya kodu ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                rightActions={
                    <Button variant="secondary" leftIcon={<RefreshCw size={14} />} onClick={loadDeficiencies} isLoading={loading}>
                        Yenile
                    </Button>
                }
            />

            {loading ? (
                <LoadingState message="Gerçek kontrol eksiklikleri veritabanından çekiliyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'code', header: 'Eksiklik Kodu', width: '150px', render: (item: any) => <CodeBadge code={item.code || item.id} /> },
                        {
                            key: 'title', header: 'Eksiklik Tanımı & Kontrol', sortable: true, render: (item: any) => (
                                <div>
                                    <div className="font-bold text-slate-900">{item.title}</div>
                                    <div className="text-xs text-slate-500 font-medium">Birim: {item.responsibleUnit || item.control?.department} • Kontrol: {item.control?.code || 'N/A'}</div>
                                </div>
                            )
                        },
                        {
                            key: 'severity', header: 'Önem Seviyesi', width: '130px', render: (item: any) => (
                                <StatusBadge value={item.severity || 'Orta'} type="severity" size="sm" />
                            )
                        },
                        { key: 'status', header: 'Durum', width: '140px', render: (item: any) => <StatusBadge value={item.status} type="status" /> },
                        { key: 'dueDate', header: 'Hedef Termin', width: '150px', render: (item: any) => <DateDisplay date={item.dueDate} className="text-xs text-slate-700" /> },
                        {
                            key: 'actions', header: 'İşlemler', width: '100px', render: (item: any) => (
                                <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => { setSelectedDeficiency(item); setActionPlanInput(item.actionPlan || ''); }}>
                                    İncele
                                </Button>
                            )
                        }
                    ]}
                    data={filteredDeficiencies}
                    searchTerm={searchTerm}
                    hasActiveFilters={quickFilter !== 'ALL'}
                    onClearFilters={() => { setSearchTerm(''); setQuickFilter('ALL'); }}
                    rowKey="id"
                    paginated={true}
                    itemsPerPage={10}
                />
            )}

            {selectedDeficiency && (
                <Modal
                    isOpen={!!selectedDeficiency}
                    onClose={() => setSelectedDeficiency(null)}
                    title={`Kontrol Eksikliği Detayı - ${selectedDeficiency.code || selectedDeficiency.id}`}
                    size="lg"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button yetki="CONTROL:EDIT" variant="secondary" onClick={() => handleUpdateStatus('Aksiyonda')} isLoading={submitting}>
                                Aksiyona Al
                            </Button>
                            <Button yetki="CONTROL:DEFICIENCY_DECIDE" variant="primary" onClick={() => handleUpdateStatus('Kapalı')} isLoading={submitting}>
                                Eksikliği Kapat
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs text-gray-700">
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1">
                            <div className="font-bold text-gray-900 text-sm">{selectedDeficiency.title}</div>
                            <div><strong>Sorumlu Birim:</strong> {selectedDeficiency.responsibleUnit || selectedDeficiency.control?.department}</div>
                            <div><strong>Önem Seviyesi:</strong> {selectedDeficiency.severity}</div>
                        </div>

                        <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1.5">
                            <div className="font-bold text-gray-900">Eksiklik Açıklaması:</div>
                            <StructuredText text={selectedDeficiency.description} />
                        </div>

                        {selectedDeficiency.rootCause && (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
                                <div className="font-bold text-amber-900">Kök Neden Analizi:</div>
                                <StructuredText text={selectedDeficiency.rootCause} />
                            </div>
                        )}

                        <div className="space-y-1">
                            <FormTextarea label="Düzeltici Aksiyon Planı:"
                                className="w-full p-2.5 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                rows={3}
                                placeholder="Düzeltici aksiyon planı ve çözüm adımlarını giriniz..."
                                value={actionPlanInput}
                                onChange={(e) => setActionPlanInput(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
