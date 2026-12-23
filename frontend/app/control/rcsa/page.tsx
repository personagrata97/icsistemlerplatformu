'use client';
import { formatDate } from '@/lib/format-utils';
import RequireRole from '@/components/auth/RequireRole';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import React, { useState, useEffect, useCallback } from 'react';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import UnitBadge from '@/components/ui/UnitBadge';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import SectionCard from '@/components/ui/SectionCard';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import { FileCheck, CheckCircle2, Clock, Plus, ShieldCheck, XCircle, RotateCcw, Grid3X3, Activity } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import useUrlTab from '@/hooks/useUrlTab';

interface SelfAssessmentRow {
    id: string;
    department: string;
    period: string;
    controlId: string;
    selfRating: 'Etkin' | 'Kısmen Etkin' | 'Etkin Değil';
    justification?: string;
    verifierName?: string;
    verificationResult?: string;
    verifiedAt?: string;
    created_at?: string;
    control?: { id: string; code: string; title: string };
}

function ControlRCSAPageContent() {
    const { showToast } = useToast();
    const [activeTab, setActiveTab] = useUrlTab(['assessments', 'heatmap', 'kci'] as const, 'assessments');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [cosoData, setCosoData] = useState<any>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [periodFilter, setPeriodFilter] = useState<string[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [verifyTarget, setVerifyTarget] = useState<SelfAssessmentRow | null>(null);

    const [selfAssessments, setSelfAssessments] = useState<SelfAssessmentRow[]>([]);
    const [controls, setControls] = useState<{ id: string; kod?: string; ad?: string; birim?: string; code?: string; title?: string; department?: string }[]>([]);

    const [newForm, setNewForm] = useState({
        controlId: '',
        department: '',
        period: `${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`,
        selfRating: 'Etkin' as 'Etkin' | 'Kısmen Etkin' | 'Etkin Değil',
        justification: '',
    });

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [saRes, invRes, cosoRes] = await Promise.all([
                controlApi.getSelfAssessments(undefined, { page: 1, pageSize: 200 }),
                controlApi.getInventory({ page: 1, pageSize: 200 }),
                controlApi.getCosoRcsaMatrix().catch(() => null),
            ]);
            const saItems = saRes?.items || (Array.isArray(saRes) ? saRes : []);
            const invItems = invRes?.items || (Array.isArray(invRes) ? invRes : []);
            setSelfAssessments(saItems);
            setControls(invItems);
            if (cosoRes) setCosoData(cosoRes);
            if (invItems.length > 0 && !newForm.controlId) {
                setNewForm((prev) => ({
                    ...prev,
                    controlId: prev.controlId || invItems[0].id,
                    department: prev.department || invItems[0].birim || invItems[0].department || 'İç Kontrol ve Uyum Müdürlüğü',
                }));
            }
        } catch (err: any) {
            showToast(err?.message || 'Öz değerlendirme verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSaveForm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newForm.controlId || !newForm.department.trim()) {
            showToast('Lütfen kontrol noktası ve ilgili birimi seçiniz.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await controlApi.createSelfAssessment({
                controlId: newForm.controlId,
                department: newForm.department.trim(),
                period: newForm.period,
                selfRating: newForm.selfRating,
                justification: newForm.justification.trim() || undefined,
            });
            setIsAddModalOpen(false);
            setNewForm((prev) => ({ ...prev, justification: '' }));
            showToast('Birim Öz Değerlendirme (RCSA) kaydı veritabanına kaydedildi.', 'success');
            await loadData();
        } catch (err: any) {
            showToast(err?.message || 'Öz değerlendirme kaydedilemedi.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerify = async (result: 'Onaylandı' | 'Revize İste' | 'Reddedildi') => {
        if (!verifyTarget) return;
        setSubmitting(true);
        try {
            await controlApi.verifySelfAssessment(verifyTarget.id, result);
            showToast(`Öz değerlendirme "${result}" olarak doğrulandı.`, 'success');
            setVerifyTarget(null);
            await loadData();
        } catch (err: any) {
            showToast(err?.message || 'Doğrulama işlemi başarısız oldu.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const normalizedRows = selfAssessments.map((item) => {
        const statusLabel = item.verificationResult === 'BEKLEMEDE' || !item.verificationResult
            ? 'Doğrulama Bekliyor'
            : item.verificationResult;
        const score = item.selfRating === 'Etkin' ? 100 : item.selfRating === 'Kısmen Etkin' ? 65 : 30;
        return {
            ...item,
            codeDisplay: item.control?.code || item.id.slice(0, 8).toLocaleUpperCase('tr-TR'),
            controlTitle: item.control?.title || 'Kontrol Noktası',
            statusLabel,
            score,
        };
    });

    const filteredAssessments = normalizedRows.filter((a) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch = !q ||
            (a.department || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (a.period || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (a.codeDisplay || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (a.controlTitle || '').toLocaleLowerCase('tr-TR').includes(q) ||
            (a.verifierName || '').toLocaleLowerCase('tr-TR').includes(q);
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(a.statusLabel);
        const matchesPeriod = periodFilter.length === 0 || periodFilter.includes(a.period);
        return matchesSearch && matchesStatus && matchesPeriod;
    });

    const approvedCount = normalizedRows.filter((a) => a.statusLabel === 'Onaylandı').length;
    const pendingCount = normalizedRows.filter((a) => a.statusLabel === 'Doğrulama Bekliyor').length;
    const completionPct = normalizedRows.length > 0 ? Math.round((approvedCount / normalizedRows.length) * 100) : 0;
    const avgScore = normalizedRows.length > 0
        ? Math.round(normalizedRows.reduce((acc, row) => acc + row.score, 0) / normalizedRows.length)
        : 0;

    const heatCellClass = (score: number) => {
        if (score >= 20) return 'bg-rose-900 text-white border-rose-950';
        if (score >= 15) return 'bg-red-100 text-red-900 border-red-300';
        if (score >= 10) return 'bg-orange-100 text-orange-900 border-orange-300';
        return 'bg-amber-50 text-amber-900 border-amber-200';
    };

    const renderHeatmap = (title: string, subtitle: string, cells: any[]) => (
        <SectionCard title={title} subtitle={subtitle} icon={<Grid3X3 size={18} className="text-primary" />}>
            <div className="space-y-2">
                <div className="grid grid-cols-5 gap-1.5">
                    {(cells || []).map((cell: any) => (
                        <div
                            key={`${cell.likelihood}-${cell.impact}`}
                            title={cell.controlCodes?.length > 0 ? cell.controlCodes.join(', ') : `Olasılık ${cell.likelihood} × Etki ${cell.impact}`}
                            className={`p-2.5 rounded-lg border text-center transition-all ${heatCellClass(cell.score)}`}
                        >
                            <div className="text-[10px] opacity-80 tabular-nums">
                                O{cell.likelihood}×E{cell.impact} ({cell.score})
                            </div>
                            <div className="text-base font-bold tabular-nums mt-0.5">{cell.count}</div>
                        </div>
                    ))}
                </div>
                <div className="flex flex-wrap gap-3 pt-2 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block" /> Düşük (1–9)</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-orange-100 border border-orange-300 inline-block" /> Orta (10–14)</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-100 border border-red-300 inline-block" /> Yüksek (15–19)</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-rose-900 border border-rose-950 inline-block" /> Kritik (20–25)</span>
                </div>
            </div>
        </SectionCard>
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title="Birim Öz Değerlendirmeleri"
                subtitle="İş birimlerinin kendi süreç içi risk ve kontrollerini dönemsel değerlendirme, 5×5 doğal/artık risk matrisi ve KCI izleme modülü"
                actions={
                    <SegmentedTabs
                        activeTab={activeTab}
                        onChange={(id) => setActiveTab(id as 'assessments' | 'heatmap' | 'kci')}
                        tabs={[
                            { id: 'assessments', label: 'Öz Değerlendirmeler', icon: FileCheck, count: normalizedRows.length },
                            { id: 'heatmap', label: 'Isı Haritası', icon: Grid3X3 },
                            { id: 'kci', label: 'Kontrol Göstergeleri', icon: Activity, count: cosoData?.kciAlerts?.length || undefined },
                        ]}
                    />
                }
            />

            {activeTab === 'assessments' && (
                <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Toplam RCSA Kaydı"
                    value={normalizedRows.length}
                    icon={FileCheck}
                    color="blue"
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Doğrulama Oranı"
                    value={`%${completionPct}`}
                    icon={CheckCircle2}
                    color="emerald"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Onaylandı'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Onaylandı' ? [] : ['Onaylandı'])}
                />
                <StatCard title="Ortalama Etkinlik Skoru" value={`%${avgScore}`} icon={ShieldCheck} color="purple" />
                <StatCard
                    title="Doğrulama Bekleyen"
                    value={pendingCount}
                    icon={Clock}
                    color="amber"
                    active={statusFilter.length === 1 && statusFilter[0] === 'Doğrulama Bekliyor'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'Doğrulama Bekliyor' ? [] : ['Doğrulama Bekliyor'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Birim, kontrol kodu veya dönem ile ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={loadData}
                filters={
                    <DataFilterPanel
                        data={normalizedRows}
                        onClear={() => { setStatusFilter([]); setPeriodFilter([]); setSearchTerm(''); }}
                        fields={[
                            { id: 'statusLabel', label: 'Durum', accessor: 'statusLabel', value: statusFilter, onChange: setStatusFilter },
                            { id: 'period', label: 'Dönem', accessor: 'period', value: periodFilter, onChange: setPeriodFilter },
                        ]}
                    />
                }
                rightActions={
                    <Button
                        variant="primary"
                        leftIcon={<Plus size={18} />}
                        onClick={() => setIsAddModalOpen(true)}
                    >
                        Yeni Öz Değerlendirme
                    </Button>
                }
            />

            {loading ? (
                <LoadingState message="Birim öz değerlendirmeleri yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        { key: 'codeDisplay', header: 'Kontrol Kodu', width: '140px', render: (item: any) => <CodeBadge code={item.codeDisplay}/> },
                        { key: 'controlTitle', header: 'Kontrol & Birim', sortable: true, render: (item: any) => (
                            <div>
                                <div className="font-semibold text-slate-900 text-xs">{item.controlTitle}</div>
                                <div className="mt-1"><UnitBadge name={item.department} /></div>
                            </div>
                        ) },
                        { key: 'period', header: 'Dönem', width: '120px' },
                        { key: 'selfRating', header: 'Birim Beyanı', width: '140px', render: (item: any) => <StatusBadge value={item.selfRating} type="status" /> },
                        { key: 'verifierName', header: 'Doğrulayan', width: '160px', render: (item: any) => <span className="text-xs font-medium text-slate-700">{item.verifierName || '-'}</span> },
                        { key: 'statusLabel', header: 'Doğrulama Durumu', width: '165px', render: (item: any) => <StatusBadge value={item.statusLabel} type="status" /> },
                        { key: 'verifiedAt', header: 'Tarih', type: 'date', width: '130px', render: (item: any) => <span className="text-xs text-slate-600 tabular-nums">{formatDate(item.verifiedAt || item.created_at)}</span> },
                        { key: 'actions', header: 'İşlem', width: '90px', align: 'right', render: (item: any) => (
                            <TableActions items={[
                                { label: item.statusLabel === 'Onaylandı' ? 'Detayı Gör' : 'Doğrula / İncele', icon: ShieldCheck, onClick: () => setVerifyTarget(item) },
                            ]} />
                        ) },
                    ]}
                    data={filteredAssessments}
                    searchTerm={searchTerm}
                    hasActiveFilters={statusFilter.length > 0 || periodFilter.length > 0}
                    onClearFilters={() => { setStatusFilter([]); setPeriodFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                    paginated
                    itemsPerPage={10}
                />
            )}
                </>
            )}

            {activeTab === 'heatmap' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                        {(cosoData?.cosoSummary || []).map((c: any) => (
                            <StatCard
                                key={c.component}
                                title={c.component}
                                value={`%${c.effectivenessRate}`}
                                color={c.effectivenessRate >= 80 ? 'emerald' : c.effectivenessRate >= 50 ? 'amber' : 'red'}
                                subtext={`${c.effectiveCount} / ${c.controlCount} kontrol etkin`}
                                icon={ShieldCheck}
                            />
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {renderHeatmap(
                            'Doğal Risk Isı Haritası (Inherent 5×5)',
                            'Kontrol uygulanmadan önceki yapısal risk dağılımı',
                            cosoData?.inherentMatrix || []
                        )}
                        {renderHeatmap(
                            'Artık Risk Isı Haritası (Residual 5×5)',
                            'Kontroller uygulandıktan sonraki kalıntı risk dağılımı',
                            cosoData?.residualMatrix || []
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'kci' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <StatCard
                            title="Tasarım Etkinliği Testi (ToD)"
                            value={cosoData?.todToeSummary?.todCount ?? 0}
                            icon={FileCheck}
                            color="blue"
                            subtext={`Etkin: ${cosoData?.todToeSummary?.todEffective ?? 0}`}
                        />
                        <StatCard
                            title="İşleyiş Etkinliği Testi (ToE)"
                            value={cosoData?.todToeSummary?.toeCount ?? 0}
                            icon={ShieldCheck}
                            color="emerald"
                            subtext={`Etkin: ${cosoData?.todToeSummary?.toeEffective ?? 0}`}
                        />
                        <StatCard
                            title="KCI Eşiği Aşan Kontrol"
                            value={cosoData?.kciAlerts?.length ?? 0}
                            icon={Activity}
                            color={(cosoData?.kciAlerts?.length ?? 0) > 0 ? 'red' : 'emerald'}
                        />
                        <StatCard
                            title="COSO 2013 İlkeleri"
                            value={cosoData?.cosoPrinciples?.length ?? 17}
                            icon={Grid3X3}
                            color="purple"
                            subtext="5 Bileşen / 17 İlke kapsamı"
                        />
                    </div>

                    <Alert
                        variant={(cosoData?.kciAlerts?.length ?? 0) > 0 ? 'warning' : 'success'}
                        title={(cosoData?.kciAlerts?.length ?? 0) > 0 ? 'KCI Eşik Aşımı Mevcut' : 'Tüm Anahtar Kontrol Göstergeleri (KCI) Eşik Dahilinde'}
                        description="ToD (Tasarım Etkinliği) ve ToE (İşleyiş Etkinliği) testleri ile KCI değerleri eşzamanlı izlenir; eşik aşan kontroller için otomatik eksiklik veya iyileştirme aksiyonu açılmalıdır."
                    />

                    <DataTable
                        data={cosoData?.kciAlerts || []}
                        rowKey="controlId"
                        paginated={false}
                        emptyTitle="KCI Eşik Aşımı Bulunmuyor"
                        emptyDescription="Tanımlı tüm kontrollerin gerçekleşen KCI değerleri eşik sınırları içindedir."
                        columns={[
                            { key: 'code', header: 'Kontrol Kodu', width: '140px', render: (r: any) => <CodeBadge code={r.code} /> },
                            { key: 'title', header: 'Kontrol Adı' },
                            { key: 'department', header: 'Sorumlu Birim', width: '200px' },
                            { key: 'kciName', header: 'KCI Göstergesi' },
                            {
                                key: 'kciActual',
                                header: 'Gerçekleşen / Eşik',
                                width: '170px',
                                render: (r: any) => (
                                    <Badge variant="danger" size="sm">
                                        {r.kciActual} / {r.kciThreshold} {r.kciUnit}
                                    </Badge>
                                )
                            }
                        ]}
                    />
                </div>
            )}

            {/* Yeni RCSA Modalı */}
            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Yeni Birim Öz Değerlendirme (RCSA) Kaydı"
                size="lg"
                footer={
                    <ModalFooter
                        onCancel={() => setIsAddModalOpen(false)}
                        submitType="submit"
                        submitForm="control-rcsa-form"
                        submitText={submitting ? 'Kaydediliyor...' : 'Öz Değerlendirmeyi Kaydet'}
                        loading={submitting}
                    />
                }
            >
                <form id="control-rcsa-form" onSubmit={handleSaveForm} className="space-y-4">
                    <CustomSelect
                        label="Kontrol Noktası"
                        options={controls.map((c) => ({ value: c.id, label: `${c.kod || c.code || '-'} - ${c.ad || c.title || 'Kontrol Noktası'}` }))}
                        value={newForm.controlId}
                        onChange={(val) => {
                            const selected = controls.find((c) => c.id === val);
                            setNewForm((prev) => ({
                                ...prev,
                                controlId: val as string,
                                department: selected?.birim || selected?.department || prev.department,
                            }));
                        }}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <FormInput
                            label="Değerlendirilen Birim"
                            required
                            value={newForm.department}
                            onChange={(e) => setNewForm({ ...newForm, department: e.target.value })}
                        />
                        <CustomSelect
                            label="Değerlendirme Dönemi"
                            options={[
                                { value: '2026-Q1', label: '2026 Q1' },
                                { value: '2026-Q2', label: '2026 Q2' },
                                { value: '2026-Q3', label: '2026 Q3' },
                                { value: '2026-Q4', label: '2026 Q4' },
                                { value: '2026-Yıllık', label: '2026 Yıllık' },
                            ]}
                            value={newForm.period}
                            onChange={(val) => setNewForm({ ...newForm, period: val as string })}
                        />
                    </div>
                    <CustomSelect
                        label="Birim Öz Değerlendirme Beyanı"
                        options={[
                            { value: 'Etkin', label: 'Etkin' },
                            { value: 'Kısmen Etkin', label: 'Kısmen Etkin' },
                            { value: 'Etkin Değil', label: 'Etkin Değil' },
                        ]}
                        value={newForm.selfRating}
                        onChange={(val) => setNewForm({ ...newForm, selfRating: val as any })}
                    />
                    <FormTextarea
                        label="Gerekçe / Kontrol İşletim Açıklaması"
                        rows={3}
                        placeholder="Dönem içindeki kontrol uygulamaları, varsa aksaklıklar ve alınan önlemler..."
                        value={newForm.justification}
                        onChange={(e) => setNewForm({ ...newForm, justification: e.target.value })}
                    />
                </form>
            </Modal>

            {/* Doğrulama Modalı */}
            <Modal
                isOpen={!!verifyTarget}
                onClose={() => setVerifyTarget(null)}
                title="İç Kontrol Doğrulama Kararı"
                size="md"
                footer={
                    verifyTarget ? (
                        <ModalFooter onCancel={() => setVerifyTarget(null)} cancelText="Kapat">
                            {verifyTarget.verificationResult !== 'Onaylandı' ? (
                                <>
                                    <Button variant="danger" leftIcon={<XCircle size={14} />} disabled={submitting} onClick={() => handleVerify('Reddedildi')}>Reddet</Button>
                                    <Button variant="secondary" leftIcon={<RotateCcw size={14} />} disabled={submitting} onClick={() => handleVerify('Revize İste')}>Revize İste</Button>
                                    <Button variant="primary" leftIcon={<CheckCircle2 size={14} />} disabled={submitting} onClick={() => handleVerify('Onaylandı')}>Onayla</Button>
                                </>
                            ) : (
                                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                                    Onaylandı (Mühürlü Kayıt)
                                </span>
                            )}
                        </ModalFooter>
                    ) : undefined
                }
            >
                {verifyTarget && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                        <div className="font-bold text-slate-900">{verifyTarget.control?.code} - {verifyTarget.control?.title}</div>
                        <div className="text-slate-600">Birim: <span className="font-semibold text-slate-800">{verifyTarget.department}</span> • Dönem: <span className="font-semibold">{verifyTarget.period}</span></div>
                        <div className="text-slate-600">Birim Beyanı: <StatusBadge value={verifyTarget.selfRating} type="status" /></div>
                        {verifyTarget.justification && (
                            <p className="pt-2 text-slate-700 border-t border-slate-200 mt-2">{verifyTarget.justification}</p>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default function ControlRCSAPage() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER', 'KONTROL_YONETICISI', 'KONTROL_UZMANI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlRCSAPageContent />
        </RequireRole>
    );
}
