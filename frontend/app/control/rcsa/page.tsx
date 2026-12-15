'use client';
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
import CustomSelect from '@/components/ui/CustomSelect';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import { FileCheck, CheckCircle2, Clock, Plus, ShieldCheck, XCircle, RotateCcw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';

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
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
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
            const [saRes, invRes] = await Promise.all([
                controlApi.getSelfAssessments(undefined, { page: 1, pageSize: 200 }),
                controlApi.getInventory({ page: 1, pageSize: 200 }),
            ]);
            const saItems = saRes?.items || (Array.isArray(saRes) ? saRes : []);
            const invItems = invRes?.items || (Array.isArray(invRes) ? invRes : []);
            setSelfAssessments(saItems);
            setControls(invItems);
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

    return (
        <div className="space-y-6">
            <PageHeader title="Birim Öz Değerlendirmeleri (RCSA)" subtitle="İş birimlerinin kendi süreç içi risk ve kontrollerini dönemsel değerlendirme modülü" />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard title="Toplam RCSA Kaydı" value={normalizedRows.length} icon={FileCheck} color="blue" />
                <StatCard title="Doğrulama Oranı" value={`%${completionPct}`} icon={CheckCircle2} color="emerald" />
                <StatCard title="Ortalama Etkinlik Skoru" value={`%${avgScore}`} icon={ShieldCheck} color="purple" />
                <StatCard title="Doğrulama Bekleyen" value={pendingCount} icon={Clock} color="amber" />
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
                        { key: 'codeDisplay', header: 'Kontrol Kodu', width: '140px', render: (item: any) => <CodeBadge code={item.codeDisplay} /> },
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
                        { key: 'verifiedAt', header: 'Tarih', type: 'date', width: '130px', render: (item: any) => <span className="text-xs text-slate-600 tabular-nums">{item.verifiedAt ? new Date(item.verifiedAt).toLocaleDateString('tr-TR') : (item.created_at ? new Date(item.created_at).toLocaleDateString('tr-TR') : '-')}</span> },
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
                />
            )}

            {/* Yeni RCSA Modalı */}
            <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Yeni Birim Öz Değerlendirme (RCSA) Kaydı" size="lg">
                <form onSubmit={handleSaveForm} className="space-y-4">
                    <CustomSelect
                        label="Kontrol Noktası"
                        options={controls.map((c) => ({ value: c.id, label: `${c.kod || c.code || '-'} — ${c.ad || c.title || 'Kontrol Noktası'}` }))}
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
                    <div className="flex justify-end gap-2 pt-3 border-t">
                        <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)}>İptal</Button>
                        <Button variant="primary" type="submit" disabled={submitting}>
                            {submitting ? 'Kaydediliyor...' : 'Öz Değerlendirmeyi Kaydet'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Doğrulama Modalı */}
            <Modal isOpen={!!verifyTarget} onClose={() => setVerifyTarget(null)} title="İç Kontrol Doğrulama Kararı" size="md">
                {verifyTarget && (
                    <div className="space-y-4 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                            <div className="font-bold text-slate-900">{verifyTarget.control?.code} — {verifyTarget.control?.title}</div>
                            <div className="text-slate-600">Birim: <span className="font-semibold text-slate-800">{verifyTarget.department}</span> • Dönem: <span className="font-semibold">{verifyTarget.period}</span></div>
                            <div className="text-slate-600">Birim Beyanı: <StatusBadge value={verifyTarget.selfRating} type="status" /></div>
                            {verifyTarget.justification && (
                                <p className="pt-2 text-slate-700 border-t border-slate-200 mt-2">{verifyTarget.justification}</p>
                            )}
                        </div>
                        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
                            <Button variant="secondary" onClick={() => setVerifyTarget(null)}>Kapat</Button>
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
                        </div>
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
