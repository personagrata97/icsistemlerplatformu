'use client';

import React, { useState, useEffect } from 'react';
import { ClipboardCheck, Plus, CheckCircle2, Clock, AlertCircle, User, Edit3, ChevronRight, FileText, Check, X, ListChecks, Send, RotateCcw, ShieldCheck } from 'lucide-react';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import PersonCell from '@/components/ui/PersonCell';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import Modal from '@/components/ui/Modal';
import Tooltip from '@/components/ui/Tooltip';
import SectionHeader from '@/components/ui/SectionHeader';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import EmptyState from '@/components/ui/EmptyState';

interface AuditProgramTabProps {
    auditId: string;
    allStaff: any[];
    canEdit?: boolean;
}

const AuditProgramTab: React.FC<AuditProgramTabProps> = ({
    auditId,
    allStaff = [],
    canEdit = true
}) => {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const [programs, setPrograms] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const isSupervisorRole =
        hasRole('ADMIN') ||
        hasRole('SUPER_ADMIN') ||
        hasRole('AUDIT_SUPERVISOR') ||
        hasRole('GOZETIM_SORUMLUSU') ||
        hasRole('AUDIT_LEAD');
    const isManagerRole =
        hasRole('ADMIN') ||
        hasRole('SUPER_ADMIN') ||
        hasRole('AUDIT_MANAGER') ||
        hasRole('KURUL_BASKANI') ||
        hasRole('AUDIT_ADMIN');

    // Program Approval & Revision States
    const [revisionModalProgram, setRevisionModalProgram] = useState<any | null>(null);
    const [revisionNote, setRevisionNote] = useState('');
    const [submittingApprovalId, setSubmittingApprovalId] = useState<string | null>(null);

    // Create Program Modal
    const [showAddProgramModal, setShowAddProgramModal] = useState(false);
    const [programBaslik, setProgramBaslik] = useState('');
    const [programAciklama, setProgramAciklama] = useState('');
    const [programSorumluId, setProgramSorumluId] = useState('');
    const [programPlanlananGun, setProgramPlanlananGun] = useState(3);

    // Create Step Modal
    const [showAddStepModal, setShowAddStepModal] = useState(false);
    const [activeProgramId, setActiveProgramId] = useState<string | null>(null);
    const [stepTestAdimi, setStepTestAdimi] = useState('');
    const [stepYontem, setStepYontem] = useState('');
    const [stepBeklenenKanit, setStepBeklenenKanit] = useState('');
    const [stepSorumluId, setStepSorumluId] = useState('');

    // Edit Step Result Modal
    const [editingStep, setEditingStep] = useState<any | null>(null);
    const [stepDurum, setStepDurum] = useState('Planlandı');
    const [stepSonuc, setStepSonuc] = useState('');
    const [stepNotlar, setStepNotlar] = useState('');

    const loadPrograms = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getAuditProgram(auditId);
            setPrograms(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to load audit programs:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (auditId) {
            loadPrograms();
        }
    }, [auditId]);

    const handleCreateProgram = async () => {
        if (!programBaslik.trim()) {
            showToast('Lütfen program başlığını giriniz', 'warning');
            return;
        }
        try {
            await auditApi.createAuditProgram(auditId, {
                baslik: programBaslik,
                aciklama: programAciklama,
                sorumluId: programSorumluId || undefined,
                planlananGun: Number(programPlanlananGun) || 0
            });
            showToast('Denetim programı başarıyla oluşturuldu', 'success');
            setShowAddProgramModal(false);
            setProgramBaslik('');
            setProgramAciklama('');
            setProgramSorumluId('');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Program oluşturulurken hata oluştu', 'error');
        }
    };

    const handleAddStep = async () => {
        if (!activeProgramId || !stepTestAdimi.trim()) {
            showToast('Lütfen test adımını giriniz', 'warning');
            return;
        }
        try {
            await auditApi.addAuditProgramStep(activeProgramId, {
                testAdimi: stepTestAdimi,
                yontem: stepYontem,
                beklenenKanit: stepBeklenenKanit,
                sorumluId: stepSorumluId || undefined
            });
            showToast('Program test adımı eklendi', 'success');
            setShowAddStepModal(false);
            setStepTestAdimi('');
            setStepYontem('');
            setStepBeklenenKanit('');
            setStepSorumluId('');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Test adımı eklenirken hata oluştu', 'error');
        }
    };

    const handleUpdateStep = async () => {
        if (!editingStep) return;
        try {
            await auditApi.updateAuditProgramStep(editingStep.id, {
                durum: stepDurum,
                sonuc: stepSonuc,
                notlar: stepNotlar
            });
            showToast('Test adımı sonucu güncellendi', 'success');
            setEditingStep(null);
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Güncelleme yapılırken hata oluştu', 'error');
        }
    };

    const handleSubmitProgramForControl = async (programId: string) => {
        setSubmittingApprovalId(programId);
        try {
            await auditApi.submitProgramForControl(programId);
            showToast('Denetim programı gözetim kontrolüne gönderildi', 'success');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Program gözetim kontrolüne gönderilemedi', 'error');
        } finally {
            setSubmittingApprovalId(null);
        }
    };

    const handleSupervisorApproveProgram = async (programId: string) => {
        setSubmittingApprovalId(programId);
        try {
            await auditApi.supervisorApproveProgram(programId);
            showToast('Gözetim onayı verildi, yönetici onayına iletildi', 'success');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Gözetim onayı verilemedi', 'error');
        } finally {
            setSubmittingApprovalId(null);
        }
    };

    const handleManagerApproveProgram = async (programId: string) => {
        setSubmittingApprovalId(programId);
        try {
            await auditApi.managerApproveProgram(programId);
            showToast('Denetim programı onaylandı', 'success');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Program onayı verilemedi', 'error');
        } finally {
            setSubmittingApprovalId(null);
        }
    };

    const handleReturnProgramForRevision = async () => {
        if (!revisionModalProgram) return;
        if (!revisionNote.trim()) {
            showToast('Lütfen revizyon gerekçesini giriniz', 'warning');
            return;
        }
        setSubmittingApprovalId(revisionModalProgram.id);
        try {
            await auditApi.returnProgramForRevision(revisionModalProgram.id, revisionNote.trim());
            showToast('Denetim programı revizyon için müfettişe iade edildi', 'success');
            setRevisionModalProgram(null);
            setRevisionNote('');
            loadPrograms();
        } catch (err: any) {
            showToast(err.message || 'Revizyon iade işlemi başarısız oldu', 'error');
        } finally {
            setSubmittingApprovalId(null);
        }
    };

    const getApprovalBadge = (onayDurumu?: string) => {
        const normalized =
            onayDurumu === 'Yönetici Onayında' ? 'Müdür Onayında'
            : onayDurumu === 'Gözetim Kontrolünde' ? 'Kontrol Bekliyor'
            : (onayDurumu || 'Taslak');
        return <StatusBadge type="approval" value={normalized} size="sm" />;
    };

    const getStatusBadge = (durum: string) => {
        const normalized =
            durum === 'Uygun' ? 'Tamamlandı'
            : durum === 'Devam' ? 'Devam Ediyor'
            : (durum || 'Planlandı');
        return <StatusBadge value={normalized} size="sm" />;
    };

    if (loading) {
        return <LoadingState message="Denetim programı yükleniyor..." />;
    }

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="card !p-0 shadow-sm overflow-hidden">
                <SectionHeader
                    title="Denetim Programı ve Test Adımları"
                    subtitle="Saha çalışmasında uygulanacak denetim prosedürleri ve test adımlarının takibi"
                    icon={ClipboardCheck}
                    rightContent={
                        canEdit ? (
                            <Button size="sm" onClick={() => setShowAddProgramModal(true)} leftIcon={<Plus size={15} />}>
                                Yeni Program Başlığı Ekle
                            </Button>
                        ) : undefined
                    }
                    className="!border-b-0"
                />
            </div>

            {/* Programs List */}
            {programs.length > 0 ? (
                programs.map((program: any, pIdx: number) => (
                    <div key={program.id} className="card !p-0 shadow-sm overflow-hidden">
                        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
                            <div className="flex items-center gap-3">
                                <span className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold text-xs">
                                    {program.sira || pIdx + 1}
                                </span>
                                <div>
                                    <h4 className="font-bold text-slate-800 text-sm">{program.baslik}</h4>
                                    {program.aciklama && (
                                        <p className="text-xs text-slate-500 mt-0.5">{program.aciklama}</p>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {getStatusBadge(program.durum)}
                                {getApprovalBadge(program.onayDurumu)}
                                {program.sorumlu && (
                                    <span className="text-xs text-slate-600 bg-white px-2.5 py-1 rounded border border-slate-200 font-medium">
                                        Sorumlu: {program.sorumlu.displayName || program.sorumlu.title}
                                    </span>
                                )}
                                {program.kontrolEden && (
                                    <span className="text-xs text-slate-600 bg-white px-2.5 py-1 rounded border border-slate-200">
                                        Gözetim: {program.kontrolEden.displayName || program.kontrolEden.firstName}
                                    </span>
                                )}
                                {program.onaylayan && (
                                    <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                                        Onay: {program.onaylayan.displayName || program.onaylayan.firstName}
                                    </span>
                                )}
                                {canEdit && (!program.onayDurumu || program.onayDurumu === 'Taslak' || program.onayDurumu === 'Revizyon Gerekli') && (
                                    <Button
                                        size="sm"
                                        variant="primary"
                                        disabled={submittingApprovalId === program.id}
                                        onClick={() => handleSubmitProgramForControl(program.id)}
                                        leftIcon={<Send size={14} />}
                                    >
                                        Kontrole Gönder
                                    </Button>
                                )}
                                {['Kontrol Bekliyor', 'Gözetim Kontrolünde'].includes(program.onayDurumu || '') && isSupervisorRole && (
                                    <>
                                        <Button
                                            size="sm"
                                            variant="primary"
                                            disabled={submittingApprovalId === program.id}
                                            onClick={() => handleSupervisorApproveProgram(program.id)}
                                            leftIcon={<ShieldCheck size={14} />}
                                        >
                                            Gözetim Onayı
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="danger"
                                            disabled={submittingApprovalId === program.id}
                                            onClick={() => {
                                                setRevisionModalProgram(program);
                                                setRevisionNote('');
                                            }}
                                            leftIcon={<RotateCcw size={14} />}
                                        >
                                            Revizyon İste
                                        </Button>
                                    </>
                                )}
                                {['Müdür Onayında', 'Yönetici Onayında'].includes(program.onayDurumu || '') && isManagerRole && (
                                    <>
                                        <Button
                                            size="sm"
                                            variant="primary"
                                            disabled={submittingApprovalId === program.id}
                                            onClick={() => handleManagerApproveProgram(program.id)}
                                            leftIcon={<CheckCircle2 size={14} />}
                                        >
                                            Programı Onayla
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="danger"
                                            disabled={submittingApprovalId === program.id}
                                            onClick={() => {
                                                setRevisionModalProgram(program);
                                                setRevisionNote('');
                                            }}
                                            leftIcon={<RotateCcw size={14} />}
                                        >
                                            Revizyon İste
                                        </Button>
                                    </>
                                )}
                                {canEdit && !['Onaylandı', 'Kontrol Bekliyor', 'Müdür Onayında'].includes(program.onayDurumu || '') && (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setActiveProgramId(program.id);
                                            setShowAddStepModal(true);
                                        }}
                                        leftIcon={<Plus size={14} />}
                                    >
                                        Test Adımı Ekle
                                    </Button>
                                )}
                            </div>
                        </div>

                        {program.onayDurumu === 'Revizyon Gerekli' && program.revisionNote && (
                            <div className="px-4 py-3 bg-red-50 border-b border-red-200 flex items-start gap-2.5">
                                <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                                <div className="text-xs text-red-800">
                                    <span className="font-semibold">Revizyon Talebi Notu:</span> {program.revisionNote}
                                </div>
                            </div>
                        )}

                        {/* Steps List */}
                        <div className="divide-y divide-slate-100">
                            {program.steps && program.steps.length > 0 ? (
                                program.steps.map((step: any, sIdx: number) => (
                                    <div key={step.id} className="p-4 hover:bg-slate-50/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                                        <div className="space-y-1 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs tabular-nums font-bold text-slate-400">
                                                    #{program.sira || pIdx + 1}.{step.sira || sIdx + 1}
                                                </span>
                                                <h5 className="font-semibold text-sm text-slate-800">{step.testAdimi}</h5>
                                            </div>

                                            {step.yontem && (
                                                <p className="text-xs text-slate-600">
                                                    <strong className="text-slate-700">Yöntem:</strong> {step.yontem}
                                                </p>
                                            )}

                                            {step.beklenenKanit && (
                                                <p className="text-xs text-slate-500 italic">
                                                    Beklenen Kanıt: {step.beklenenKanit}
                                                </p>
                                            )}

                                            {step.sonuc && (
                                                <div className="mt-2 text-xs bg-slate-100 p-2 rounded border border-slate-200 text-slate-800">
                                                    <strong className="text-slate-900">Test Sonucu:</strong> {step.sonuc}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                            {getStatusBadge(step.durum)}
                                            {canEdit && (
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    leftIcon={<Edit3 size={14} />}
                                                    onClick={() => {
                                                        setEditingStep(step);
                                                        setStepDurum(step.durum || 'Planlandı');
                                                        setStepSonuc(step.sonuc || '');
                                                        setStepNotlar(step.notlar || '');
                                                    }}
                                                >
                                                    Sonuç Gir
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="p-6 text-center text-xs text-slate-500 italic">
                                    Bu program başlığı altında henüz tanımlanmış test adımı bulunmuyor.
                                </div>
                            )}
                        </div>
                    </div>
                ))
            ) : (
                <div className="card shadow-sm">
                    <EmptyState
                        icon={ListChecks}
                        title="Henüz Denetim Programı Tanımlanmadı"
                        description="Saha çalışmasına başlamak için denetim programı başlıkları ve test adımlarını ekleyin."
                    />
                </div>
            )}

            {/* Add Program Modal (Merkezi Modal) */}
            <Modal
                isOpen={showAddProgramModal}
                onClose={() => setShowAddProgramModal(false)}
                title="Yeni Denetim Programı Başlığı"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowAddProgramModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleCreateProgram}>
                            Program Oluştur
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Program Başlığı *
                        </label>
                        <FormInput
                            type="text"
                            value={programBaslik}
                            onChange={e => setProgramBaslik(e.target.value)}
                            placeholder="Örn: Kredi Tahsis Süreçleri Kontrolü"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Açıklama / Amaç
                        </label>
                        <FormTextarea
                            rows={3}
                            value={programAciklama}
                            onChange={e => setProgramAciklama(e.target.value)}
                            placeholder="Program kapsamındaki amaçlar..."
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Sorumlu Müfettiş
                        </label>
                        <CustomSelect
                            value={programSorumluId}
                            onChange={(val) => setProgramSorumluId(val as string)}
                            options={allStaff.map(s => ({ value: s.id, label: s.name || s.displayName }))}
                            placeholder="Sorumlu seçiniz..."
                        />
                    </div>
                </div>
            </Modal>

            {/* Add Step Modal (Merkezi Modal) */}
            <Modal
                isOpen={showAddStepModal}
                onClose={() => setShowAddStepModal(false)}
                title="Test Adımı Ekle"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setShowAddStepModal(false)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleAddStep}>
                            Test Adımını Kaydet
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Test Adımı Açıklaması *
                        </label>
                        <FormTextarea
                            rows={2}
                            value={stepTestAdimi}
                            onChange={e => setStepTestAdimi(e.target.value)}
                            placeholder="Gerçekleştirilecek test adımını detaylı yazınız..."
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Test Yöntemi (Sorgulama, Örnekleme vb.)
                        </label>
                        <FormInput
                            type="text"
                            value={stepYontem}
                            onChange={e => setStepYontem(e.target.value)}
                            placeholder="Örn: %100 Populasyon Veri Analizi"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Beklenen Kanıt / Belge
                        </label>
                        <FormInput
                            type="text"
                            value={stepBeklenenKanit}
                            onChange={e => setStepBeklenenKanit(e.target.value)}
                            placeholder="Örn: Kredi Onay Komitesi Karar Tutanağı"
                        />
                    </div>
                </div>
            </Modal>

            {/* Edit Step Result Modal (Merkezi Modal) */}
            <Modal
                isOpen={!!editingStep}
                onClose={() => setEditingStep(null)}
                title="Test Sonucu ve Değerlendirme"
                size="md"
                footer={
                    <div className="flex justify-end gap-3 w-full">
                        <Button variant="secondary" onClick={() => setEditingStep(null)}>
                            İptal
                        </Button>
                        <Button variant="primary" onClick={handleUpdateStep}>
                            Sonucu Kaydet
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Test Durumu *
                        </label>
                        <CustomSelect
                            value={stepDurum}
                            onChange={(val) => setStepDurum(val as string)}
                            options={[
                                { value: 'Planlandı', label: 'Planlandı' },
                                { value: 'Devam Ediyor', label: 'Devam Ediyor' },
                                { value: 'Tamamlandı', label: 'Tamamlandı (Uygun)' },
                                { value: 'Bulgu Oluştu', label: 'Bulgu Oluştu' }
                            ]}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                            Test Sonucu / Tespiti
                        </label>
                        <FormTextarea
                            rows={4}
                            value={stepSonuc}
                            onChange={e => setStepSonuc(e.target.value)}
                            placeholder="Yapılan test ve sonucunu açıklayınız..."
                        />
                    </div>
                </div>
            </Modal>

            {/* Program Revizyon İste Modal */}
            <Modal
                isOpen={!!revisionModalProgram}
                onClose={() => {
                    setRevisionModalProgram(null);
                    setRevisionNote('');
                }}
                title="Program İçin Revizyon İste"
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button
                            variant="secondary"
                            onClick={() => {
                                setRevisionModalProgram(null);
                                setRevisionNote('');
                            }}
                        >
                            Vazgeç
                        </Button>
                        <Button
                            variant="danger"
                            disabled={!revisionNote.trim() || !!submittingApprovalId}
                            onClick={handleReturnProgramForRevision}
                        >
                            Revizyona İade Et
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
                        <strong>{revisionModalProgram?.baslik}</strong> programı revizyon için müfettişe iade edilecektir. Gerekçenizi açıkça belirtiniz.
                    </div>
                    <FormTextarea
                        label="Revizyon Gerekçesi *"
                        rows={4}
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                        placeholder="Örn: Örnekleme adımı risk kapsamına göre güncellenmeli..."
                    />
                </div>
            </Modal>
        </div>
    );
};

export default AuditProgramTab;
