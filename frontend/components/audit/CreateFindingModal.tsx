import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Save, Paperclip, Trash2, Info, AlertCircle, CheckCircle2, FileText, Lightbulb, Check, RefreshCw, AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import Switch from '@/components/ui/Switch';
import { auditApi, Audit, Finding, Process, Risk, Control, CreateFindingDto, SavingsFinanceRule, Workpaper } from '@/lib/audit-api';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FieldLabel from '@/components/ui/FieldLabel';
import FormTextarea from '@/components/ui/FormTextarea';
import DatePicker from '@/components/ui/DatePicker';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import SectionCard from '@/components/ui/SectionCard';
import { FileUpload } from '@/components/ui/FileUpload';
import { SOLUTION_CATEGORIES, MAX_DAYS_MATRIX, checkDueDateCompliance } from '@/lib/finding-policy';
import { formatDate } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';

interface CreateFindingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: (finding?: any) => void;
    preSelectedAuditId?: string | number;
    editFindingId?: string | number;
    initialFinding?: any;
}

const RISK_CATEGORIES = [
    'Operasyonel', 'Finansal', 'Uyum', 'BT', 'İtibar', 'Suistimal', 'Mevzuat',
    'Suç Gelirleri ve Yaptırım', 'Kişisel Veri Güvenliği', 'Bilgi Sistemleri Mevzuatı',
    'Sızma Testi', 'İş Sürekliliği', 'Diğer'
];

const KART_RENGI = {
    red: { kutu: 'bg-red-50/80 border-red-200', ikon: 'bg-red-100 text-red-600', ad: 'text-red-700', isaret: 'bg-red-500 border-red-500' },
    teal: { kutu: 'bg-teal-50/80 border-teal-200', ikon: 'bg-teal-100 text-teal-600', ad: 'text-teal-700', isaret: 'bg-teal-500 border-teal-500' },
    primary: { kutu: 'bg-primary/5 border-primary', ikon: 'bg-primary text-white', ad: 'text-primary', isaret: 'bg-primary border-primary' },
};

function SecimKarti({ ad, aciklama, Ikon, renk, secili, onDegis }: {
    ad: string; aciklama: string; Ikon: React.ElementType; renk: keyof typeof KART_RENGI; secili: boolean; onDegis: (secili: boolean) => void;
}) {
    const r = KART_RENGI[renk];
    return (
        <button
            type="button" role="checkbox" aria-checked={secili} onClick={() => onDegis(!secili)}
            className={`w-full self-end flex items-center gap-3 p-2 rounded-xl border text-left transition-colors min-h-[46px] ${secili ? r.kutu : 'bg-white border-gray-300 hover:bg-gray-50'}`}
        >
            <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${secili ? r.ikon : 'bg-gray-100 text-gray-500'}`}><Ikon size={18} /></span>
            <span className="flex-1 min-w-0">
                <span className={`block text-xs font-bold ${secili ? r.ad : 'text-gray-800'}`}>{ad}</span>
                <span className="block text-[11px] text-gray-600 leading-tight mt-0.5 font-medium">{aciklama}</span>
            </span>
            <span className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${secili ? r.isaret : 'border-gray-300'}`}>
                {secili && <Check size={12} className="text-white" />}
            </span>
        </button>
    );
}

const CreateFindingModal: React.FC<CreateFindingModalProps> = ({ isOpen, onClose, onSuccess, preSelectedAuditId, editFindingId, initialFinding }) => {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [allFindings, setAllFindings] = useState<Finding[]>([]);
    const [inspectorFiles, setInspectorFiles] = useState<File[]>([]);
    const [calismaKagitlari, setCalismaKagitlari] = useState<Workpaper[]>([]);

    // RCM Entegrasyonu Eyaleti
    const [processes, setProcesses] = useState<Process[]>([]);
    const [risks, setRisks] = useState<Risk[]>([]);
    const [controls, setControls] = useState<Control[]>([]);
    const [inspectors, setInspectors] = useState<any[]>([]);
    const [selectedRuleId, setSelectedRuleId] = useState<string>('');
    const [mevzuatKurallari, setMevzuatKurallari] = useState<SavingsFinanceRule[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        auditApi.getSamplingRules().then(setMevzuatKurallari).catch(() => showToast('Mevzuat kuralları yüklenemedi.', 'error'));
    }, [isOpen, showToast]);

    const [form, setForm] = useState({
        auditId: '',
        title: '',
        risk: 'Orta',
        categories: [] as string[],
        solutionCategory: '',
        criteria: '',
        content: '',
        rootCause: '',
        effect: '',
        inspectorRecommendation: '',
        dueDate: '',
        // Professional Audit Features
        isRepeatFinding: false,
        relatedFindingId: '',
        tags: [] as string[],
        workingPaperRef: '',
        otherDescription: '', // For 'Diğer' category
        resolvedDuringAudit: false, // Denetim Esnasında Giderildi
        // RCM Entegrasyonu Verisi
        processId: '',
        riskId: '',
        controlId: '',
        financialImpact: '',
        regulatoryRisk: false, // İdari yaptırım riski
        // Sorumlu Müfettiş Ataması
        assignedUserId: '',
        // Peer Review Integration
        reviewerId: '',
        auditTestId: ''
    });

    useEffect(() => {
        if (isOpen) {
            loadAudits();
            loadAllFindings();
            loadInspectors();
            if (editFindingId && initialFinding) {
                setForm({
                    auditId: String(initialFinding.auditId),
                    title: initialFinding.title || '',
                    risk: initialFinding.riskLevel || initialFinding.risk || 'Orta',
                    categories: Array.isArray(initialFinding.category)
                        ? initialFinding.category
                        : (typeof initialFinding.category === 'string' && initialFinding.category.trim()
                            ? initialFinding.category.split(', ').map((c: string) => c.trim()).filter(Boolean)
                            : []),
                    solutionCategory: initialFinding.solutionCategory || '',
                    criteria: initialFinding.criteria || '',
                    content: initialFinding.description || '',
                    rootCause: initialFinding.rootCause?.startsWith('Diğer: ') ? 'Diğer' : initialFinding.rootCause || '',
                    effect: initialFinding.effect || '',
                    inspectorRecommendation: initialFinding.recommendation || '',
                    dueDate: initialFinding.dueDate
                        ? (typeof initialFinding.dueDate === 'string'
                            ? initialFinding.dueDate.split('T')[0]
                            : new Date(initialFinding.dueDate).toISOString().split('T')[0])
                        : '',
                    // Professional Audit Features
                    isRepeatFinding: initialFinding.isRecurring || false,
                    relatedFindingId: initialFinding.recurringFindingId || '',
                    tags: initialFinding.tags || [],
                    workingPaperRef: initialFinding.workpaperId || '',
                    otherDescription: initialFinding.rootCause?.startsWith('Diğer: ') ? initialFinding.rootCause.slice(7) : '',
                    // RCM Entegrasyonu Kontrolü
                    processId: initialFinding.processId || '',
                    riskId: initialFinding.riskId || '',
                    controlId: initialFinding.controlId || '',
                    financialImpact: initialFinding.financialImpact != null ? String(initialFinding.financialImpact) : '',
                    regulatoryRisk: initialFinding.regulatoryRisk || false,
                    // Sorumlu Müfettiş
                    assignedUserId: initialFinding.assignedUserId || '',
                    // Peer Review
                    reviewerId: initialFinding.reviewerId || '',
                    auditTestId: initialFinding.auditTestId || '',
                    resolvedDuringAudit: initialFinding.resolvedDuringAudit || false
                });
            } else if (preSelectedAuditId) {
                setForm(prev => ({ ...prev, auditId: String(preSelectedAuditId) }));
            }
        } else {
            setForm({
                auditId: '',
                title: '',
                risk: 'Orta',
                categories: [],
                solutionCategory: '',
                criteria: '',
                content: '',
                rootCause: '',
                effect: '',
                inspectorRecommendation: '',
                dueDate: '',
                // Professional Audit Features
                isRepeatFinding: false,
                relatedFindingId: '',
                tags: [],
                workingPaperRef: '',
                otherDescription: '',
                resolvedDuringAudit: false,
                // RCM Integration
                processId: '',
                riskId: '',
                controlId: '',
                financialImpact: '',
                regulatoryRisk: false,
                // Sorumlu Müfettiş
                assignedUserId: '',
                // Peer Review
                reviewerId: '',
                auditTestId: ''
            });
            setInspectorFiles([]);
            setSelectedRuleId('');
        }
    }, [isOpen, preSelectedAuditId, editFindingId, initialFinding]);

    const extractArray = <T,>(data: any): T[] => {
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.items)) return data.items;
        if (data && Array.isArray(data.data)) return data.data;
        return [];
    };

    const loadAudits = async () => {
        try {
            const data = await auditApi.getAudits();
            setAudits(extractArray<Audit>(data));
        } catch (error) {
            console.error('Failed to load audits', error);
            setAudits([]);
        }
    };

    const loadAllFindings = async () => {
        try {
            const data = await auditApi.getFindings();
            setAllFindings(extractArray<Finding>(data));
        } catch (error) {
            console.error('Failed to load findings', error);
            setAllFindings([]);
        }
    };

    const loadInspectors = async () => {
        try {
            setInspectors(extractArray<any>(await auditApi.getStaff()).filter(u => u.active));
        } catch (error) {
            console.error('Müfettiş listesi yüklenemedi', error);
            setInspectors([]);
        }
    };

    // Denetim değiştiğinde RCM verilerini yükle
    useEffect(() => {
        const loadRcmData = async () => {
            if (!form.auditId) {
                setProcesses([]);
                setRisks([]);
                setControls([]);
                return;
            }

            const safeAudits = Array.isArray(audits) ? audits : [];
            const selectedAudit = safeAudits.find(a => String(a.id) === String(form.auditId));
            if (!selectedAudit?.unitId) {
                setProcesses([]);
                return;
            }

            try {
                const procs = await auditApi.getProcesses(selectedAudit.unitId);
                setProcesses(extractArray<any>(procs));
            } catch (e) {
                console.error('Failed to load processes', e);
                setProcesses([]);
            }
        };

        loadRcmData();
    }, [form.auditId, audits]);

    // Load risks when process changes
    useEffect(() => {
        const loadRisks = async () => {
            if (!form.processId) {
                setRisks([]);
                setControls([]);
                return;
            }
            try {
                const riskData = await auditApi.getRisks(form.processId);
                setRisks(extractArray<any>(riskData));
            } catch (e) {
                console.error('Failed to load risks', e);
                setRisks([]);
            }
        };
        loadRisks();
    }, [form.processId]);

    // Load controls when risk changes
    useEffect(() => {
        const loadControls = async () => {
            if (!form.riskId) {
                setControls([]);
                return;
            }
            try {
                const controlData = await auditApi.getControls(form.riskId);
                setControls(extractArray<any>(controlData));
            } catch (e) {
                console.error('Failed to load controls', e);
                setControls([]);
            }
        };
        loadControls();
    }, [form.riskId]);

    useEffect(() => {
        if (!isOpen || !form.auditId) { setCalismaKagitlari([]); return; }
        let gecerli = true;
        auditApi.getWorkpapers(form.auditId)
            .then(k => { if (gecerli) setCalismaKagitlari(extractArray<Workpaper>(k)); })
            .catch(() => { if (gecerli) setCalismaKagitlari([]); });
        return () => { gecerli = false; };
    }, [isOpen, form.auditId]);

    const removeFile = (idx: number) => setInspectorFiles(prev => prev.filter((_, i) => i !== idx));

    const handleCategoryToggle = (cat: string) => {
        setForm(prev => ({
            ...prev,
            categories: prev.categories.includes(cat)
                ? prev.categories.filter(c => c !== cat)
                : [...prev.categories, cat]
        }));
    };

    const handleSuggestFinancialImpact = () => {
        if (!form.content) {
            showToast('Lütfen önce bulgu içeriğini doldurun.', 'error');
            return;
        }

        // Metin içindeki sayısal değerleri regex ile ararız (AI değildir)
        const numbers = form.content.match(/[\d.,]+/g);
        if (numbers && numbers.length > 0) {
            const parsed = numbers.map(n => parseFloat(n.replace(/\./g, '').replace(',', '.'))).filter(n => !isNaN(n) && n > 1000);
            if (parsed.length > 0) {
                const maxNum = Math.max(...parsed);
                setForm(prev => ({ ...prev, financialImpact: String(Math.round(maxNum)) }));
                showToast('Metin içindeki sayısal verilerden tahmini bir tutar önerildi. Lütfen doğrulayın.', 'info');
            } else {
                showToast('Metin içinde 1.000 TL üzerinde bir tutar bulunamadı. Lütfen manuel girin.', 'warning');
            }
        } else {
            showToast('Metin içinde sayısal veri bulunamadı. Lütfen parasal etkiyi manuel girin.', 'warning');
        }
    };

    const selectedAudit = useMemo(() => {
        const safeAudits = Array.isArray(audits) ? audits : [];
        return safeAudits.find(a => String(a.id) === String(form.auditId));
    }, [audits, form.auditId]);

    const isBranchAudit = useMemo(() => {
        if (!selectedAudit) return false;
        return Boolean(
            (selectedAudit as any).type?.toLowerCase().includes('şube') ||
            (selectedAudit as any).type?.toLowerCase().includes('sube') ||
            selectedAudit.title?.toLowerCase().includes('şube') ||
            selectedAudit.title?.toLowerCase().includes('sube')
        );
    }, [selectedAudit]);

    const dueDateCompliance = useMemo(() => {
        return checkDueDateCompliance({
            dueDate: form.dueDate,
            risk: form.risk,
            solutionCategory: form.solutionCategory,
            isBranch: isBranchAudit,
        });
    }, [form.dueDate, form.risk, form.solutionCategory, isBranchAudit]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (!form.auditId) {
                showToast('Lütfen denetim seçin.', 'error');
                setLoading(false);
                return;
            }

            if (form.dueDate && !dueDateCompliance.isValid) {
                showToast(dueDateCompliance.error || 'Seçilen termin tarihi prosedüre uygun değil.', 'error');
                setLoading(false);
                return;
            }

            const payload: CreateFindingDto = {
                auditId: String(form.auditId),
                title: form.title,
                risk: form.risk,
                description: form.content,
                criteria: form.criteria,
                rootCause: form.rootCause === 'Diğer' ? `Diğer: ${form.otherDescription}` : form.rootCause,
                effect: form.effect,
                recommendation: form.inspectorRecommendation,
                dueDate: form.dueDate,
                category: form.categories.join(', '),
                solutionCategory: form.solutionCategory,
                resolvedDuringAudit: form.resolvedDuringAudit,
                isRepeatFinding: form.isRepeatFinding,
                relatedFindingId: form.isRepeatFinding ? form.relatedFindingId : '',
                tags: form.tags,
                processId: form.processId,
                riskId: form.riskId,
                controlId: form.controlId,
                financialImpact: form.financialImpact ? parseFloat(form.financialImpact) : null,
                auditTestId: form.auditTestId,
                workpaperId: form.workingPaperRef,
                assignedUserId: form.assignedUserId,
                regulatoryRisk: form.regulatoryRisk,
                reviewerId: form.reviewerId,
            };

            let response;
            if (editFindingId) {
                response = await auditApi.updateFinding(String(editFindingId), payload);
            } else {
                response = await auditApi.createFinding(payload);
            }

            const findingId = editFindingId ? String(editFindingId) : String(response.id);

            // Bulgu kaydedildi; yüklenemeyen kanıt kaydı geri almaz, kanıt sekmesinden yeniden eklenir
            const yuklenemeyen: string[] = [];
            for (const file of inspectorFiles) {
                await auditApi.uploadFindingEvidence(findingId, file).catch(() => yuklenemeyen.push(file.name));
            }
            if (yuklenemeyen.length) showToast(`Bulgu kaydedildi ancak şu dosyalar yüklenemedi: ${yuklenemeyen.join(', ')}`, 'warning');
            else showToast(editFindingId ? 'Bulgu güncellendi.' : 'Bulgu oluşturuldu.', 'success');

            if (onSuccess) onSuccess(response);
            onClose();
        } catch (err: any) {
            showToast(getUserErrorMessage(err, 'Bulgu kaydedilemedi.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={editFindingId ? 'Bulguyu Düzenle' : 'Yeni Bulgu Oluştur'}
            size="2xl"
            footer={
                <div className="flex justify-end w-full gap-3">
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={onClose}
                        className="min-w-[120px]"
                        disabled={loading}
                    >
                        İptal
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form="createFindingForm"
                        className="min-w-[160px] shadow-lg shadow-primary/20"
                        disabled={loading}
                        isLoading={loading}
                    >
                        {loading ? 'Kaydediliyor...' : (editFindingId ? 'Değişiklikleri Kaydet' : 'Bulguyu Kaydet')}
                    </Button>
                </div>
            }
        >
            <form id="createFindingForm" onSubmit={handleSubmit} className="space-y-6">
                {/* Section 1: Genel Bilgiler */}
                <SectionCard
                    title="Genel Bilgiler"
                    icon={<Info size={16} />}
                    compact
                    bodyClassName="space-y-6"
                >

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <CustomSelect
                            label="Kural Şablonu"
                            value={selectedRuleId}
                            onChange={(val) => {
                                const ruleId = val as string;
                                setSelectedRuleId(ruleId);
                                const rule = mevzuatKurallari.find(r => r.id === ruleId);
                                if (rule) {
                                    setForm(prev => ({
                                        ...prev,
                                        title: `[${rule.code}] ${rule.findingTemplate.title}`,
                                        risk: rule.riskLevel,
                                        categories: Array.from(new Set([...prev.categories, 'Mevzuat', 'Uyum', 'Operasyonel'])),
                                        criteria: `${rule.findingTemplate.criteria}\n\n• ${rule.periodComparison.previousPeriod.periodLabel}: ${rule.periodComparison.previousPeriod.thresholdSummary}\n• ${rule.periodComparison.currentPeriod.periodLabel}: ${rule.periodComparison.currentPeriod.thresholdSummary}`,
                                        content: `${rule.findingTemplate.conditionTemplate}\n\nKontrol Edilen Dönemsel Değişkenler:\n${rule.variables.map(v => `- ${v}`).join('\n')}\n\nAykırılık Kuralı: ${rule.formulaSummary}`,
                                        rootCause: rule.findingTemplate.rootCause,
                                        effect: rule.findingTemplate.effect,
                                        inspectorRecommendation: rule.findingTemplate.recommendation,
                                        regulatoryRisk: true
                                    }));
                                    showToast(`"${rule.code}" şablonu bulgu alanlarına aktarıldı.`, 'info');
                                }
                            }}
                            options={[
                                { value: '', label: 'Şablon kullanma' },
                                ...mevzuatKurallari.map(r => ({
                                    value: r.id,
                                    label: `[${r.code}] ${r.title}`
                                }))
                            ]}
                            showSearch
                        />
                        {(() => {
                            const activeRule = mevzuatKurallari.find(r => r.id === selectedRuleId);
                            if (!activeRule) return null;
                            return (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                                    <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                                        <div className="font-bold text-slate-700 mb-0.5">{activeRule.periodComparison.previousPeriod.periodLabel}</div>
                                        <div className="text-slate-600">{activeRule.periodComparison.previousPeriod.thresholdSummary}</div>
                                    </div>
                                    <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200">
                                        <div className="font-bold text-amber-900 mb-0.5">{activeRule.periodComparison.currentPeriod.periodLabel}</div>
                                        <div className="text-amber-800">{activeRule.periodComparison.currentPeriod.thresholdSummary}</div>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <div className="md:col-span-2">
                            <CustomSelect
                                label="İlgili Denetim *"
                                value={form.auditId}
                                onChange={(val) => setForm({ ...form, auditId: val as string })}
                                options={[
                                    { value: "", label: "Denetim Seçin" },
                                    ...(Array.isArray(audits) ? audits : []).map(a => ({ value: String(a.id), label: `${a.code ? `[${a.code}] ` : ''}${a.title}` }))
                                ]}
                                disabled={!!preSelectedAuditId}
                                showSearch
                            />
                        </div>
                        <div>
                            <FormInput label="Bulgu Numarası" value={initialFinding && editFindingId ? initialFinding.code || '-' : ''} placeholder="Kaydedince verilir" disabled readOnly />
                        </div>
                        <div>
                            <CustomSelect
                                label="Risk Seviyesi"
                                value={form.risk}
                                onChange={(val) => setForm({ ...form, risk: val as string })}
                                options={[
                                    { value: "Kritik", label: "Kritik" },
                                    { value: "Yüksek", label: "Yüksek" },
                                    { value: "Orta", label: "Orta" },
                                    { value: "Düşük", label: "Düşük" }
                                ]}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="md:col-span-2">
                            <FormInput label="Bulgu Başlığı"
                                placeholder="Bulgunun özeti (Örn: Yetkisiz Erişim Tespiti)"
                                value={form.title}
                                onChange={e => setForm({ ...form, title: e.target.value })}
                                required
                            />
                        </div>
                        <div className="md:col-span-2">
                            <FieldLabel label="Kategoriler" />
                            <div className="flex flex-wrap gap-2">
                                {RISK_CATEGORIES.map(cat => (
                                    <Button
                                        key={cat}
                                        type="button"
                                        size="sm"
                                        aria-pressed={form.categories.includes(cat)}
                                        onClick={() => handleCategoryToggle(cat)}
                                        variant={form.categories.includes(cat) ? "primary" : "secondary"}
                                    >
                                        {cat}
                                    </Button>
                                ))}
                            </div>
                        </div>
                            <CustomSelect
                                label="Sorumlu Müfettiş"
                                value={form.assignedUserId}
                                onChange={(val) => {
                                    const nextAssigned = val as string;
                                    setForm(prev => ({
                                        ...prev,
                                        assignedUserId: nextAssigned,
                                        reviewerId: nextAssigned && prev.reviewerId === nextAssigned ? '' : prev.reviewerId
                                    }));
                                }}
                                options={[
                                    { value: "", label: "Atanmadı" },
                                    ...(Array.isArray(inspectors) ? inspectors : []).map(req => ({ value: String(req.id), label: req.displayName || req.username }))
                                ]}
                                showSearch
                                placeholder="Sorumlu seçiniz..."
                            />
                            <CustomSelect
                                label="İnceleyen Müfettiş"
                                value={form.reviewerId}
                                onChange={(val) => setForm({ ...form, reviewerId: val as string })}
                                options={[
                                    { value: "", label: "Atanmadı" },
                                    ...(Array.isArray(inspectors) ? inspectors : [])
                                        .filter(req => !form.assignedUserId || String(req.id) !== String(form.assignedUserId))
                                        .map(req => ({ value: String(req.id), label: req.displayName || req.username }))
                                ]}
                                showSearch
                                placeholder="Seçiniz..."
                            />
                    </div>

                    {/* Professional Audit Features Row */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-4 border-t border-gray-100">
                        <SecimKarti
                            ad="İdari Yaptırım Riski" aciklama="Yasal ya da idari yaptırım doğurabilir" Ikon={AlertCircle} renk="red"
                            secili={form.regulatoryRisk} onDegis={regulatoryRisk => setForm(prev => ({ ...prev, regulatoryRisk }))}
                        />
                        <SecimKarti
                            ad="Denetim Esnasında Giderildi" aciklama="Onaydan sonra tebliğ edilmez" Ikon={CheckCircle2} renk="teal"
                            secili={form.resolvedDuringAudit} onDegis={resolvedDuringAudit => setForm(prev => ({ ...prev, resolvedDuringAudit }))}
                        />
                        <SecimKarti
                            ad="Tekrarlayan Bulgu" aciklama="Önceki denetimlerde de tespit edilmişti" Ikon={RefreshCw} renk="primary"
                            secili={form.isRepeatFinding} onDegis={isRepeatFinding => setForm(prev => ({ ...prev, isRepeatFinding, relatedFindingId: isRepeatFinding ? prev.relatedFindingId : '' }))}
                        />

                        {/* Related Finding Dropdown */}
                        <div>
                            <CustomSelect
                                label="İlişkili Geçmiş Bulgu"
                                value={form.relatedFindingId}
                                onChange={(val) => {
                                    const newVal = val as string;
                                    setForm({
                                        ...form,
                                        relatedFindingId: newVal,
                                        isRepeatFinding: newVal ? true : false
                                    });
                                }}
                                options={[
                                    { value: "", label: "Seçiniz" },
                                    ...(Array.isArray(allFindings) ? allFindings : [])
                                        .filter(f => !editFindingId || String(f.id) !== String(editFindingId))
                                        .map(f => ({
                                            value: String(f.id),
                                            label: `[${f.code || 'BLG'}] ${f.title}`
                                        }))
                                ]}
                                showSearch
                            />
                        </div>

                        {/* Working Paper Reference */}
                        <div>
                            <CustomSelect
                                label="Çalışma Kağıdı"
                                value={form.workingPaperRef}
                                onChange={(val) => setForm({ ...form, workingPaperRef: val as string })}
                                options={[
                                    { value: "", label: "Seçiniz" },
                                    ...calismaKagitlari.map(k => ({ value: String(k.id), label: k.title || k.filename || 'Çalışma Kağıdı' }))
                                ]}
                                showSearch
                            />
                        </div>

                        {/* Tags Input */}
                        <div>
                            <FormInput
                                label="Etiketler"
                                placeholder="Enter ile ekle: zimmet, yetki..."
                                onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const input = e.target as HTMLInputElement;
                                        const value = input.value.trim();
                                        if (value && !form.tags.includes(value)) {
                                            setForm({ ...form, tags: [...form.tags, value] });
                                            input.value = '';
                                        }
                                    }
                                }}
                            />
                            {form.tags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {form.tags.map((tag, idx) => (
                                        <span key={idx} className="inline-flex items-center gap-1 text-[10px] bg-primary/10 text-primary px-2 py-1 rounded-full font-bold">
                                            {tag}
                                            <X size={10} className="cursor-pointer hover:text-red-500" onClick={() => setForm({ ...form, tags: form.tags.filter((_, i) => i !== idx) })} />
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* RCM Integration Section */}
                    {processes.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-gray-100">
                            <div>
                                <CustomSelect
                                    label="İlişkili Süreç"
                                    value={form.processId}
                                    onChange={(val) => setForm({ ...form, processId: val as string, riskId: '', controlId: '' })}
                                    options={[
                                        { value: "", label: "Süreç Seçiniz" },
                                        ...processes.map(p => ({ value: p.id, label: p.name }))
                                    ]}
                                    showSearch
                                />
                            </div>

                            <div>
                                <CustomSelect
                                    label="İlişkili Risk"
                                    value={form.riskId}
                                    onChange={(val) => setForm({ ...form, riskId: val as string, controlId: '' })}
                                    options={[
                                        { value: "", label: "Risk Seçiniz" },
                                        ...risks.map(r => ({ value: r.id, label: `${r.code ? `[${r.code}] ` : ''}${r.name} (${r.level})` }))
                                    ]}
                                    disabled={!form.processId}
                                    showSearch
                                />
                            </div>

                            <div>
                                <CustomSelect
                                    label="İlişkili Kontrol"
                                    value={form.controlId}
                                    onChange={(val) => setForm({ ...form, controlId: val as string })}
                                    options={[
                                        { value: "", label: "Kontrol Seçiniz" },
                                        ...controls.map(c => ({ value: c.id, label: `${c.code ? `[${c.code}] ` : ''}${c.name}` }))
                                    ]}
                                    disabled={!form.riskId}
                                    showSearch
                                />
                            </div>
                        </div>
                    )}
                </SectionCard>

                {/* Section 2: Bulgu Detayları */}
                <SectionCard
                    title="Bulgu Detayları"
                    icon={<AlertCircle size={16} />}
                    compact
                >
                    <div className="space-y-4">
                        <FormTextarea
                            label="Kriter"
                            rows={2}
                            placeholder="İlgili mevzuat, yönetmelik veya prosedür maddeleri..."
                            value={form.criteria}
                            onChange={e => setForm({ ...form, criteria: e.target.value })}
                        />
                        <FormTextarea
                            label="Mevcut Durum"
                            required
                            rows={4}
                            placeholder="Mevcut durumun detaylı açıklaması, incelenen örneklemler, göze çarpan eksikliklerin somut verileri ..."
                            value={form.content}
                            onChange={e => setForm({ ...form, content: e.target.value })}
                        />
                        <div>
                            <CustomSelect
                                label="Kök Neden Kategorisi"
                                value={form.rootCause || ""}
                                onChange={(val) => setForm({ ...form, rootCause: val as string })}
                                options={[
                                    { value: "", label: "Kök Neden Seçiniz..." },
                                    { value: "Personel Eksikliği / Yetersizliği", label: "Personel Eksikliği / Yetersizliği" },
                                    { value: "Süreç / Prosedür Uyumsuzluğu", label: "Süreç / Prosedür Uyumsuzluğu" },
                                    { value: "Sistem / Altyapı Yetersizliği", label: "Sistem / Altyapı Yetersizliği" },
                                    { value: "Kontrol Ortamının Zafiyeti", label: "Kontrol Ortamının Zafiyeti" },
                                    { value: "Mevzuat Uyumsuzluğu", label: "Mevzuat Uyumsuzluğu" },
                                    { value: "Eğitim / Farkındalık Eksikliği", label: "Eğitim / Farkındalık Eksikliği" },
                                    { value: "Diğer", label: "Diğer" }
                                ]}
                            />
                        </div>
                        {form.rootCause === 'Diğer' && (
                            <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                                <FormTextarea
                                    label="Diğer Kök Neden Açıklaması"
                                    required
                                    rows={2}
                                    placeholder="Lütfen kök nedeni açıklayın..."
                                    value={form.otherDescription}
                                    onChange={e => setForm({ ...form, otherDescription: e.target.value })}
                                />
                            </div>
                        )}
                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label className="form-label text-red-700 !mb-0">Tahmini Finansal Etki</label>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={handleSuggestFinancialImpact}
                                    className="h-6 text-[10px] px-2 py-0 font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 border-purple-100"
                                    leftIcon={<Lightbulb size={12} />}
                                >
                                    Metindeki Tutarı Al
                                </Button>
                            </div>
                            <MoneyInput
                                placeholder="Varsa tahmini finansal kayıp tutarı..."
                                value={form.financialImpact}
                                onChange={e => setForm({ ...form, financialImpact: e.target.value })}
                            />
                        </div>
                        <FormTextarea
                            label="Etki"
                            rows={2}
                            placeholder="Bu durumun yaratacağı potansiyel veya gerçekleşen etki (Maddi kayıp, itibar kaybı vb.)"
                            value={form.effect || ''}
                            onChange={e => setForm({ ...form, effect: e.target.value })}
                        />
                        <FormTextarea
                            label="Müfettiş Önerisi"
                            rows={2}
                            placeholder="Önerilen aksiyonlar..."
                            value={form.inspectorRecommendation}
                            onChange={e => setForm({ ...form, inspectorRecommendation: e.target.value })}
                        />
                    </div>
                </SectionCard>

                {/* Section 3: Kanıtlar ve Tarih */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <SectionCard
                        title="Bulgu Kanıtı"
                        icon={<Paperclip size={16} />}
                        compact
                        bodyClassName="space-y-4"
                    >
                        <div>
                            <FileUpload
                                label=""
                                description="Kanıt dosyalarını buraya bırakın veya tıklayarak seçin (PDF, Görsel, Ofis)"
                                multiple={true}
                                hideList={true}
                                onFileSelect={(files) => {
                                    if (files) { const secilen = Array.from(files); setInspectorFiles(prev => [...prev, ...secilen]); }
                                }}
                            />
                        </div>
                        {inspectorFiles.length > 0 && (
                            <div className="grid grid-cols-1 gap-2 mt-4 max-h-32 overflow-y-auto px-1.5 py-1 -mx-1.5 custom-scrollbar">
                                {inspectorFiles.map((file, idx) => (
                                    <div key={idx} className="flex items-center justify-between bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl text-xs">
                                        <div className="flex items-center gap-2 truncate">
                                            <FileText size={14} className="text-gray-500" />
                                            <span className="font-medium text-gray-700 truncate">{file.name}</span>
                                        </div>
                                        <Tooltip content="Sil">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                aria-label="Sil"
                                                onClick={() => removeFile(idx)}
                                                className="h-7 w-7 !p-0 text-gray-400 hover:text-red-500 hover:bg-red-50"
                                                type="button"
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        </Tooltip>
                                    </div>
                                ))}
                            </div>
                        )}
                    </SectionCard>

                    <SectionCard
                        title="Çözüm Kategorisi ve Termin Tarihi"
                        icon={<Save size={16} />}
                        compact
                        bodyClassName="flex flex-col justify-between space-y-4"
                    >
                        <div>
                            
                            <div className="space-y-4">
                                <div>
                                    <CustomSelect
                                        label="Çözüm Kategorisi"
                                        value={form.solutionCategory}
                                        onChange={(val) => {
                                            const cat = val as string;
                                            setForm(prev => {
                                                const maxD = MAX_DAYS_MATRIX[prev.risk]?.[cat];
                                                let autoDate = prev.dueDate;
                                                if (maxD !== undefined && !prev.dueDate) {
                                                    const d = new Date();
                                                    d.setDate(d.getDate() + maxD);
                                                    autoDate = d.toISOString().split('T')[0];
                                                }
                                                return { ...prev, solutionCategory: cat, dueDate: autoDate };
                                            });
                                        }}
                                        options={[
                                            { value: "", label: "Kategori Seçiniz" },
                                            ...SOLUTION_CATEGORIES.map(c => ({
                                                value: c,
                                                label: c
                                            }))
                                        ]}
                                    />
                                </div>

                                <div className="form-group">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className="text-xs font-bold text-gray-700">Termin Tarihi</label>
                                        {dueDateCompliance.maxAllowedDate && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setForm(prev => ({ ...prev, dueDate: dueDateCompliance.maxAllowedDate || '' }))}
                                                className="!h-auto !px-1 !py-0.5 text-[11px] font-bold text-primary hover:bg-transparent hover:underline"
                                            >
                                                En geç tarihi yaz ({formatDate(dueDateCompliance.maxAllowedDate)})
                                            </Button>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <DatePicker
                                            value={form.dueDate}
                                            onChange={date => setForm({ ...form, dueDate: date })}
                                            error={!dueDateCompliance.isValid}
                                        />
                                    </div>
                                    <p className="text-[11px] text-gray-400 mt-1 font-medium">Bu tarihe kadar aksiyonların tamamlanması beklenmektedir.</p>
                                </div>

                                {/* Mevzuat Uyarı ve Bilgilendirme Kartı */}
                                {!dueDateCompliance.isValid && dueDateCompliance.error && (
                                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-start gap-2 animate-in fade-in">
                                        <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                                        <span>{dueDateCompliance.error}</span>
                                    </div>
                                )}
                                {dueDateCompliance.isValid && dueDateCompliance.warning && (
                                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium flex items-start gap-2 animate-in fade-in">
                                        <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                                        <span>{dueDateCompliance.warning}</span>
                                    </div>
                                )}
                                {dueDateCompliance.isValid && form.solutionCategory && !dueDateCompliance.warning && (
                                    <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-xl text-[11px] text-emerald-800 font-medium flex items-center gap-1.5">
                                        <CheckCircle2 size={14} className="text-emerald-600" />
                                        <span>Süre uygun (en fazla {dueDateCompliance.maxDays} gün)</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </SectionCard>
                </div>

            </form>
        </Modal>
    );
};

export default CreateFindingModal;
