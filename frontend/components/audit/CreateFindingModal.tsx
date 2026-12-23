import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Save, Paperclip, Plus, Trash2, Info, AlertCircle, CheckCircle2, MessageSquare, ClipboardCheck, FileText, Loader2, ChevronDown, HelpCircle, Link2, Lightbulb, Shield, Activity, CheckCircle, Check, RefreshCw, AlertTriangle } from 'lucide-react';
import ActionList from './ActionList';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import Switch from '@/components/ui/Switch';
import { auditApi, Audit, Finding, Process, Risk, Control, CreateFindingDto, SavingsFinanceRule } from '@/lib/audit-api';
import { adminApi } from '@/lib/admin-api';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import DatePicker from '@/components/ui/DatePicker';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import SectionCard from '@/components/ui/SectionCard';
import { FileUpload } from '@/components/ui/FileUpload';
import { SOLUTION_CATEGORIES, MAX_DAYS_MATRIX, checkDueDateCompliance } from '@/lib/finding-policy';
import { getRiskTextColor } from '@/lib/risk-colors';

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

const CreateFindingModal: React.FC<CreateFindingModalProps> = ({ isOpen, onClose, onSuccess, preSelectedAuditId, editFindingId, initialFinding }) => {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [allFindings, setAllFindings] = useState<Finding[]>([]);
    const [similarFindings, setSimilarFindings] = useState<Finding[]>([]);
    const [inspectorFiles, setInspectorFiles] = useState<File[]>([]);
    const [unitFiles, setUnitFiles] = useState<File[]>([]);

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
        findingCode: '',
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
        isAgreed: null as boolean | null,
        disagreementReason: '',
        actionPlan: '',
        actions: [] as Array<{ id: string; action: string; dueDate: string; responsible: string }>,
        finalInspectorOpinion: '',
        // Professional Audit Features
        isRepeatFinding: false,
        relatedFindingId: '',
        tags: [] as string[],
        workingPaperRef: '',
        otherDescription: '', // For 'Diğer' category
        isAgreedPre: false, // Fast-Track Mutabakat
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
                    findingCode: initialFinding.code || '',
                    title: initialFinding.title || '',
                    risk: initialFinding.riskLevel || 'Orta',
                    categories: Array.isArray(initialFinding.category)
                        ? initialFinding.category
                        : (typeof initialFinding.category === 'string' && initialFinding.category.trim()
                            ? initialFinding.category.split(', ').map((c: string) => c.trim()).filter(Boolean)
                            : []),
                    solutionCategory: initialFinding.solutionCategory || '',
                    criteria: initialFinding.criteria || '',
                    content: initialFinding.description || '',
                    rootCause: initialFinding.rootCause || '',
                    effect: initialFinding.effect || '',
                    inspectorRecommendation: initialFinding.recommendation || '',
                    dueDate: initialFinding.dueDate
                        ? (typeof initialFinding.dueDate === 'string'
                            ? initialFinding.dueDate.split('T')[0]
                            : new Date(initialFinding.dueDate).toISOString().split('T')[0])
                        : '',
                    isAgreed: initialFinding.isAgreed,
                    disagreementReason: initialFinding.disagreementReason || '',
                    actionPlan: initialFinding.actionPlan || '',
                    actions: initialFinding.actions || [],
                    finalInspectorOpinion: initialFinding.finalInspectorOpinion || '',
                    // Professional Audit Features
                    isRepeatFinding: initialFinding.isRepeatFinding || false,
                    relatedFindingId: initialFinding.relatedFindingId || '',
                    tags: initialFinding.tags || [],
                    workingPaperRef: initialFinding.workingPaperRef || '',
                    otherDescription: initialFinding.otherDescription || '',
                    isAgreedPre: false, // Default false on edit unless we want to load it
                    // RCM Entegrasyonu Kontrolü
                    processId: initialFinding.processId || '',
                    riskId: initialFinding.riskId || '',
                    controlId: initialFinding.controlId || '',
                    financialImpact: initialFinding.financialImpact || '',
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
                findingCode: '',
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
                isAgreed: null,
                disagreementReason: '',
                actionPlan: '',
                actions: [],
                finalInspectorOpinion: '',
                // Professional Audit Features
                isRepeatFinding: false,
                relatedFindingId: '',
                tags: [],
                workingPaperRef: '',
                otherDescription: '',
                isAgreedPre: false,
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
            setUnitFiles([]);
        }
    }, [isOpen, preSelectedAuditId, editFindingId, initialFinding]);

    useEffect(() => {
        const generateCode = async () => {
            const safeAudits = Array.isArray(audits) ? audits : [];
            const safeFindings = Array.isArray(allFindings) ? allFindings : [];
            if (form.auditId && safeAudits.length > 0) {
                const selectedAudit = safeAudits.find(a => String(a.id) === String(form.auditId));

                // Only generate if we don't have a code or if it's a new finding (not editing an existing one with a code)
                // If editing, we generally keep the code, unless user cleared it.
                if (selectedAudit && (!form.findingCode || !editFindingId)) {
                    try {
                        // 1. Get Unit Code
                        let unitCode = 'GEN'; // Default
                        if (selectedAudit.unit) {
                            // Try to get a code from unit name (e.g., "Operasyon" -> "OPR", "Bilgi Teknolojileri" -> "BT")
                            const name = selectedAudit.unit.name || '';
                            if (name.length >= 3) {
                                unitCode = name.substring(0, 3).toUpperCase();
                                // Custom mappings could go here (e.g. if name is "İnsan Kaynakları" -> "IK")
                                const customMap: Record<string, string> = {
                                    'İnsan Kaynakları': 'IK',
                                    'Bilgi Teknolojileri': 'BT',
                                    'İç Denetim': 'ID',
                                    'Risk Yönetimi': 'RY'
                                };
                                if (customMap[name]) unitCode = customMap[name];
                            }
                        }

                        // 2. Get Year
                        const year = new Date().getFullYear();

                        // 3. Get Sequence
                        // Use the already-loaded allFindings state, which has proper Finding[] type
                        const relevantFindings = safeFindings.filter((f: Finding) =>
                            String(f.auditId) === String(form.auditId) &&
                            f.code && f.code.startsWith(`${unitCode}-${year}`)
                        );

                        // Parse existing codes to find max sequence
                        let maxSeq = 0;
                        relevantFindings.forEach((f: Finding) => {
                            const parts = (f.code || '').split('-');
                            if (parts.length === 3) {
                                const seq = parseInt(parts[2]);
                                if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
                            }
                        });

                        const nextSeq = (maxSeq + 1).toString().padStart(3, '0');

                        setForm(prev => ({
                            ...prev,
                            findingCode: `${unitCode}-${year}-${nextSeq}`
                        }));

                    } catch (error) {
                        console.error('Error generating finding code:', error);
                        // Fallback
                        setForm(prev => ({
                            ...prev,
                            findingCode: `BUL-${new Date().getFullYear()}-${Math.floor(Math.random() * 1000)}`
                        }));
                    }
                }
            }
        };

        generateCode();
    }, [form.auditId, audits, allFindings]);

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
            const rawUsers = await adminApi.getUsers();
            const users = extractArray<any>(rawUsers);
            // Filter users who might act as reviewers. Usually inspectors/auditors.
            // Using a loose filter here so it's robust. If they have 'Müfettiş' in title or role.
            const reviewers = users.filter((u: any) =>
                (Array.isArray(u.roles) && u.roles.some((r: any) => r.name?.toLowerCase().includes('müfettiş'))) ||
                (u.title && u.title?.toLowerCase().includes('müfettiş'))
            );
            // Fallback to all users if nothing matches (for testing)
            setInspectors(reviewers.length > 0 ? reviewers : users);
        } catch (error) {
            console.error('Failed to load users for inspector list', error);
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

    // Removed Smart Similarity Detection as requested

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, target: 'inspector' | 'unit') => {
        if (e.target.files) {
            const newFiles = Array.from(e.target.files);
            if (target === 'inspector') {
                setInspectorFiles(prev => [...prev, ...newFiles]);
            } else if (target === 'unit') {
                setUnitFiles(prev => [...prev, ...newFiles]);
            }
        }
    };

    const removeFile = (idx: number, target: 'inspector' | 'unit') => {
        if (target === 'inspector') {
            setInspectorFiles(prev => prev.filter((_: File, i: number) => i !== idx));
        } else if (target === 'unit') {
            setUnitFiles(prev => prev.filter((_: File, i: number) => i !== idx));
        }
    };

    const addAction = () => {
        setForm(prev => ({
            ...prev,
            actions: [...prev.actions, { id: Date.now().toString(), action: '', dueDate: '', responsible: '' }]
        }));
    };

    const removeAction = (id: string) => {
        setForm(prev => ({
            ...prev,
            actions: prev.actions.filter(a => a.id !== id)
        }));
    };

    const updateAction = (id: string, field: string, value: string) => {
        setForm(prev => ({
            ...prev,
            actions: prev.actions.map(a => a.id === id ? { ...a, [field]: value } : a)
        }));
    };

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
                showToast(dueDateCompliance.error || 'Seçilen aksiyon tarihi mevzuata uygun değildir.', 'error');
                setLoading(false);
                return;
            }

            const payload: CreateFindingDto = {
                auditId: String(form.auditId),
                title: form.title,
                risk: form.risk,
                description: form.content,
                criteria: form.criteria || undefined,
                rootCause: form.rootCause === 'Diğer' ? `Diğer: ${form.otherDescription}` : (form.rootCause || undefined),
                effect: form.effect || undefined, // undefined instead of null
                recommendation: form.inspectorRecommendation || undefined,
                dueDate: form.dueDate || undefined,
                category: form.categories.join(', '),
                solutionCategory: form.solutionCategory || undefined,
                status: form.resolvedDuringAudit
                    ? 'Denetim Esnasında Giderildi'
                    : (editFindingId && initialFinding?.status
                        ? initialFinding.status
                        : (form.isAgreedPre ? 'Mutabakat Bekliyor' : 'Taslak')),
                isAgreed: form.isAgreedPre ? true : (typeof form.isAgreed === 'boolean' ? form.isAgreed : undefined), // boolean | undefined
                disagreementReason: form.isAgreed === false ? form.disagreementReason : undefined,
                actionPlan: form.actionPlan || undefined,
                finalInspectorOpinion: form.finalInspectorOpinion || undefined,
                // Professional Audit Features
                isRepeatFinding: form.isRepeatFinding || false,
                relatedFindingId: form.relatedFindingId || undefined,
                tags: form.tags.length > 0 ? form.tags : undefined,
                workingPaperRef: form.workingPaperRef || undefined,
                // RCM Integration
                processId: form.processId || undefined,
                riskId: form.riskId || undefined,
                controlId: form.controlId || undefined,
                financialImpact: form.financialImpact ? parseFloat(form.financialImpact) : undefined,
                // References
                auditTestId: form.auditTestId || undefined,
                workpaperId: form.workingPaperRef || undefined,
                actions: form.actions && form.actions.length > 0 ? form.actions : undefined,
                // Sorumlu Müfettiş Ataması
                assignedUserId: form.assignedUserId || undefined,
                // İdari Yaptırım Riski
                regulatoryRisk: form.regulatoryRisk || false,
                // Peer Review
                reviewerId: form.reviewerId || undefined
            };

            let response;
            if (editFindingId) {
                response = await auditApi.updateFinding(String(editFindingId), payload);
            } else {
                response = await auditApi.createFinding(payload);
            }

            const findingId = editFindingId ? String(editFindingId) : String(response.id);

            // Upload Inspector Files
            if (inspectorFiles.length > 0) {
                for (const file of inspectorFiles) {
                    await auditApi.uploadFindingEvidence(findingId, file);
                }
            }

            // Upload Unit Files
            if (unitFiles.length > 0) {
                for (const file of unitFiles) {
                    await auditApi.uploadFindingEvidence(findingId, file);
                }
            }

            showToast(`Bulgu başarıyla ${editFindingId ? 'güncellendi' : 'oluşturuldu'}`, 'success');

            if (onSuccess) onSuccess(response);
            onClose();
        } catch (err: any) {
            console.error('Bulgu oluşturma hatası:', err);
            showToast(err.message || 'Bulgu oluşturulurken bir hata oluştu.', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Merkezi risk renkleri: Düşük=Sarı, Orta=Turuncu, Yüksek=Kırmızı, Kritik=Bordo
    const getRiskSelectClass = (risk: string) => `${getRiskTextColor(risk)} font-bold`;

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
                        {loading ? 'Kaydediliyor...' : (form.isAgreedPre ? 'Onaya Gönder (Fast-Track)' : (editFindingId ? 'Değişiklikleri Kaydet' : 'Bulguyu Kaydet'))}
                    </Button>
                </div>
            }
        >
            <form id="createFindingForm" onSubmit={handleSubmit} className="space-y-6">
                {/* Section 1: Genel Bilgiler */}
                <SectionCard
                    title="Genel Bilgiler ve Dönemsel Kural Seti Seçimi"
                    icon={<Info size={16} />}
                    compact
                    bodyClassName="space-y-6"
                >

                    {/* Tasarruf Finansman Dönemsel Kural Seti Şablon Seçici */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <CustomSelect
                            label="Tasarruf Finansman Dönemsel Kural Seti Şablonu (Otomatik 5C ve Değişken Doldurma)"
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
                                    showToast(`"${rule.code}" dönemsel kural seti şablonu ve kontrol değişkenleri bulgu alanlarına aktarıldı.`, 'info');
                                }
                            }}
                            options={[
                                { value: '', label: 'Manuel Bulgu Girişi (Kural Şablonu Seçilmedi)' },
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
                                labelClassName="form-label"
                            />
                        </div>
                        <div>
                            <FormInput label="Bulgu Numarası"
                                type="text"
                                className="w-full border-gray-200 rounded-xl p-3 bg-gray-100/50 text-sm font-bold text-gray-700"
                                value={form.findingCode}
                                onChange={e => setForm({ ...form, findingCode: e.target.value })}
                            />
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
                                labelClassName="form-label"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="md:col-span-2 space-y-2 h-full flex flex-col">
                            <FormTextarea label="Bulgu Başlığı" className="min-h-[110px] h-full resize-none"
                                placeholder="Bulgunun özeti (Örn: Yetkisiz Erişim Tespiti)"
                                value={form.title}
                                onChange={e => setForm({ ...form, title: e.target.value })}
                                required
                            />
                        </div>
                        <div className="relative group space-y-2 h-full flex flex-col">
                            <label className="form-label">Kategoriler</label>
                            <div className="flex flex-col gap-2 h-full">
                                <div className="flex flex-wrap gap-1.5 p-2 bg-gray-50 border border-gray-300 rounded-xl min-h-[110px] h-full content-start">
                                    {RISK_CATEGORIES.map(cat => (
                                        <Button
                                            key={cat}
                                            type="button"
                                            onClick={() => handleCategoryToggle(cat)}
                                            variant={form.categories.includes(cat) ? "primary" : "secondary"}
                                            className={`h-7 text-[10px] px-2 py-1 rounded-lg font-bold transition-all border ${!form.categories.includes(cat) && 'bg-white text-gray-500 border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
                                        >
                                            {cat}
                                        </Button>
                                    ))}
                                </div>
                                {form.categories.includes('Diğer') && (
                                    <FormInput
                                        type="text" className="text-xs animate-in fade-in slide-in-from-top-1"
                                        placeholder="Diğer risk kategorisini belirtiniz..."
                                        value={form.otherDescription}
                                        onChange={e => setForm({ ...form, otherDescription: e.target.value })}
                                    />
                                )}
                            </div>
                        </div>
                        <div className="flex flex-col justify-end gap-3 h-full">
                            <CustomSelect
                                label="Sorumlu Müfettiş (Aksiyon Takibi)"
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
                                labelClassName="form-label text-slate-800"
                                placeholder="Sorumlu seçiniz..."
                            />
                            <CustomSelect
                                label="Çapraz İncelemeci (Opsiyonel)"
                                value={form.reviewerId}
                                onChange={(val) => setForm({ ...form, reviewerId: val as string })}
                                options={[
                                    { value: "", label: "İncelemeci Atanmasın" },
                                    ...(Array.isArray(inspectors) ? inspectors : [])
                                        .filter(req => !form.assignedUserId || String(req.id) !== String(form.assignedUserId))
                                        .map(req => ({ value: String(req.id), label: req.displayName || req.username }))
                                ]}
                                showSearch
                                labelClassName="form-label text-primary"
                                placeholder="..."
                            />
                        </div>
                    </div>

                    {/* Professional Audit Features Row */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-4 border-t border-gray-100">
                         {/* İdari Yaptırım Riski Toggle */}
                        <div>
                            <label className="form-label">Regülatif Risk</label>
                            <div
                                onClick={() => setForm(prev => ({ ...prev, regulatoryRisk: !prev.regulatoryRisk }))}
                                className={`
                                            cursor-pointer w-full flex items-center gap-3 p-2 rounded-xl border transition-all select-none group min-h-[46px]
                                            ${form.regulatoryRisk
                                        ? 'bg-red-50/80 border-red-200 shadow-sm'
                                        : 'bg-white border-gray-300 hover:border-red-200 hover:bg-red-50/30'
                                    }
                                        `}
                            >
                                <div className={`
                                            w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0
                                            ${form.regulatoryRisk ? 'bg-red-100 text-red-600 shadow-sm border border-red-200' : 'bg-gray-100 text-gray-500 group-hover:text-red-500 group-hover:bg-red-50'}
                                        `}>
                                    <AlertCircle size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className={`text-xs font-bold transition-colors truncate ${form.regulatoryRisk ? 'text-red-700' : 'text-gray-800'}`}>
                                        İdari Yaptırım Riski
                                    </p>
                                    <p className="text-[11px] text-gray-600 leading-tight mt-0.5 font-medium">
                                        İdari ve Yasal Yaptırım
                                    </p>
                                </div>
                                <div className={`
                                            w-5 h-5 rounded border flex items-center justify-center transition-all shrink-0
                                            ${form.regulatoryRisk ? 'bg-red-500 border-red-500' : 'border-gray-300 bg-transparent'}
                                        `}>
                                    <Check size={12} className={`text-white transition-transform ${form.regulatoryRisk ? 'scale-100' : 'scale-0'}`} />
                                </div>
                            </div>
                        </div>

                        {/* Pre-Agreed Fast Track Toggle */}
                        <div>
                            <label className="form-label">Mutabakat Durumu</label>
                            <div
                                onClick={() => setForm(prev => ({ ...prev, isAgreedPre: !prev.isAgreedPre }))}
                                className={`
                                            cursor-pointer w-full flex items-center gap-3 p-2 rounded-xl border transition-all select-none group min-h-[46px]
                                            ${form.isAgreedPre
                                        ? 'bg-blue-50/50 border-blue-200 shadow-sm'
                                        : 'bg-white border-gray-300 hover:border-blue-200 hover:bg-blue-50/30'
                                    }
                                        `}
                            >
                                <div className={`
                                            w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0
                                            ${form.isAgreedPre ? 'bg-blue-100 text-blue-600 shadow-sm border border-blue-200' : 'bg-gray-100 text-gray-500 group-hover:text-blue-500 group-hover:bg-blue-50'}
                                        `}>
                                    <ClipboardCheck size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className={`text-xs font-bold transition-colors truncate ${form.isAgreedPre ? 'text-blue-700' : 'text-gray-800'}`}>
                                        Önceden Mutabık Kalındı
                                    </p>
                                    <p className="text-[11px] text-gray-600 leading-tight mt-0.5 font-medium">
                                        (Fast-Track Kapanış)
                                    </p>
                                </div>
                                <div className={`
                                            w-5 h-5 rounded border flex items-center justify-center transition-all shrink-0
                                            ${form.isAgreedPre ? 'bg-blue-500 border-blue-500' : 'border-gray-300 bg-transparent'}
                                        `}>
                                    <Check size={12} className={`text-white transition-transform ${form.isAgreedPre ? 'scale-100' : 'scale-0'}`} />
                                </div>
                            </div>
                        </div>

                        {/* Denetim Esnasında Giderildi Toggle */}
                        <div>
                            <label className="form-label">Saha Düzeltme</label>
                            <div
                                onClick={() => setForm(prev => ({ ...prev, resolvedDuringAudit: !prev.resolvedDuringAudit, ...(prev.resolvedDuringAudit ? {} : { isAgreedPre: false }) }))}
                                className={`
                                            cursor-pointer w-full flex items-center gap-3 p-2 rounded-xl border transition-all select-none group min-h-[46px]
                                            ${form.resolvedDuringAudit
                                        ? 'bg-teal-50/80 border-teal-200 shadow-sm'
                                        : 'bg-white border-gray-300 hover:border-teal-200 hover:bg-teal-50/30'
                                    }
                                        `}
                            >
                                <div className={`
                                            w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0
                                            ${form.resolvedDuringAudit ? 'bg-teal-100 text-teal-600 shadow-sm border border-teal-200' : 'bg-gray-100 text-gray-500 group-hover:text-teal-500 group-hover:bg-teal-50'}
                                        `}>
                                    <CheckCircle2 size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className={`text-xs font-bold transition-colors truncate ${form.resolvedDuringAudit ? 'text-teal-700' : 'text-gray-800'}`}>
                                        Denetim Esnasında Giderildi
                                    </p>
                                    <p className="text-[11px] text-gray-600 leading-tight mt-0.5 font-medium">
                                        Tebliğ ger. (kayıt amaçlı)
                                    </p>
                                </div>
                                <div className={`
                                            w-5 h-5 rounded border flex items-center justify-center transition-all shrink-0
                                            ${form.resolvedDuringAudit ? 'bg-teal-500 border-teal-500' : 'border-gray-300 bg-transparent'}
                                        `}>
                                    <Check size={12} className={`text-white transition-transform ${form.resolvedDuringAudit ? 'scale-100' : 'scale-0'}`} />
                                </div>
                            </div>
                        </div>

                        {/* Repeat Finding Card Toggle */}
                        <div>
                            <label className="form-label">Tekerrür Durumu</label>
                            <div
                                onClick={() => setForm(prev => ({ ...prev, isRepeatFinding: !prev.isRepeatFinding }))}
                                className={`
                                            cursor-pointer w-full flex items-center gap-3 p-2 rounded-xl border transition-all select-none group min-h-[46px]
                                            ${form.isRepeatFinding
                                        ? 'bg-primary/5 border-primary shadow-sm'
                                        : 'bg-white border-gray-300 hover:border-primary/30 hover:bg-gray-50'
                                    }
                                        `}
                            >
                                <div className={`
                                            w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0
                                            ${form.isRepeatFinding ? 'bg-primary text-white shadow-sm' : 'bg-gray-100 text-gray-500 group-hover:text-primary group-hover:bg-primary/10'}
                                        `}>
                                    <RefreshCw size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className={`text-xs font-bold transition-colors truncate ${form.isRepeatFinding ? 'text-primary' : 'text-gray-800'}`}>
                                        Tekerrür Eden Bulgu
                                    </p>
                                    <p className="text-[11px] text-gray-600 leading-tight mt-0.5 font-medium">
                                        Geçmiş denetimlerde tespit edilmiş mi?
                                    </p>
                                </div>
                                <div className={`
                                            w-5 h-5 rounded border flex items-center justify-center transition-all shrink-0
                                            ${form.isRepeatFinding ? 'bg-primary border-primary' : 'border-gray-300 bg-transparent'}
                                        `}>
                                    <Check size={12} className={`text-white transition-transform ${form.isRepeatFinding ? 'scale-100' : 'scale-0'}`} />
                                </div>
                            </div>
                        </div>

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
                                    { value: "", label: "Seçiniz (Opsiyonel)" },
                                    ...(Array.isArray(allFindings) ? allFindings : [])
                                        .filter(f => !editFindingId || String(f.id) !== String(editFindingId))
                                        .map(f => ({
                                            value: String(f.id),
                                            label: `[${f.code || 'BLG'}] ${f.title}`
                                        }))
                                ]}
                                showSearch
                                labelClassName="form-label"
                            />
                        </div>

                        {/* Working Paper Reference */}
                        <div>
                            <CustomSelect
                                label="Çalışma Kağıdı Ref."
                                value={form.workingPaperRef}
                                onChange={(val) => setForm({ ...form, workingPaperRef: val as string })}
                                options={[
                                    { value: "", label: "Seçiniz (Opsiyonel)" },
                                    ...(() => {
                                        const safeAudits = Array.isArray(audits) ? audits : [];
                                        const selected = safeAudits.find(a => String(a.id) === String(form.auditId));
                                        if (!selected?.workpapers) return [];
                                        try {
                                            const rawWp = typeof selected.workpapers === 'string'
                                                ? JSON.parse(selected.workpapers as unknown as string)
                                                : selected.workpapers;
                                            return (Array.isArray(rawWp) ? rawWp : []).map((wp: any) => ({
                                                value: String(wp.id || wp.code || wp.name),
                                                label: wp.name || wp.title || wp.code || 'Çalışma Kağıdı'
                                            }));
                                        } catch {
                                            return [];
                                        }
                                    })()
                                ]}
                                showSearch
                                labelClassName="form-label"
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
                                        { value: "", label: "Süreç Seçiniz (Opsiyonel)" },
                                        ...processes.map(p => ({ value: p.id, label: p.name }))
                                    ]}
                                    showSearch
                                    labelClassName="form-label"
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
                                    labelClassName="form-label"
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
                                    labelClassName="form-label"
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
                            label="Kriter - Dayanak"
                            rows={2}
                            placeholder="İlgili mevzuat, yönetmelik veya prosedür maddeleri..."
                            value={form.criteria}
                            onChange={e => setForm({ ...form, criteria: e.target.value })}
                        />
                        <FormTextarea
                            label="Bulgu İçeriği"
                            required
                            rows={4}
                            placeholder="Mevcut durumun detaylı açıklaması, incelenen örneklemler, göze çarpan eksikliklerin somut verileri (5N1K)..."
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
                                labelClassName="form-label"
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
                                    Metinden Tutar Hesapla
                                </Button>
                            </div>
                            <MoneyInput
                                placeholder="Varsa tahmini finansal kayıp tutarı..."
                                value={form.financialImpact}
                                onChange={e => setForm({ ...form, financialImpact: e.target.value })}
                            />
                        </div>
                        <FormTextarea
                            label="Etki (Sonuç)"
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

                {/* Section 2.5: Fast-Track Mutabakat Detayları (Sadece 'Önceden Mutabık Kalındı' seçiliyse) */}
                {form.isAgreedPre && (
                    <section className="bg-blue-50/30 p-6 rounded-2xl shadow-sm border border-blue-100 space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="flex items-center gap-2 border-b border-blue-100 pb-4 mb-2">
                            <ClipboardCheck size={18} className="text-blue-600" />
                            <h3 className="font-bold text-blue-800">Tek Tuşla Onay (Fast-Track)</h3>
                            <span className="ml-auto text-xs font-bold text-blue-600 bg-blue-100 px-2 py-1 rounded-md">Senaryo 2</span>
                        </div>
                        <div className="grid grid-cols-1 gap-6">
                            <div className="space-y-4">
                                <div className="bg-white border border-blue-100 p-4 rounded-xl flex items-start gap-3">
                                    <Info size={20} className="text-blue-500 shrink-0 mt-0.5" />
                                    <p className="text-sm text-blue-800 leading-relaxed">
                                        Bulguyu kaydettiğinizde durumu otomatik olarak <strong className="font-bold">"Mutabakat Bekliyor"</strong> olacak ve ilgili birim yöneticisine sistemden onay e-postası (Magic Link) iletilecektir. Birim onayı tek tuşla verdiğinde bulgu <strong className="font-bold">"Aksiyon Bekliyor"</strong> durumuna geçerek mutabakat tamamlanacaktır.
                                    </p>
                                </div>
                                <FormTextarea
                                    label="Birim Cevabı / Alınan Aksiyon Özeti"
                                    required={form.isAgreedPre}
                                    rows={3}
                                    placeholder="Birim yetkilisi adına girilecek alınan aksiyon kararı (Bu metin onaya gidecektir)..."
                                    value={form.actionPlan}
                                    onChange={e => setForm({ ...form, actionPlan: e.target.value })}
                                />
                            </div>
                        </div>
                    </section>
                )}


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
                                    if (files) handleFileChange({ target: { files } } as any, 'inspector');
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
                                                onClick={() => removeFile(idx, 'inspector')}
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
                                            { value: "", label: "Kategori Seçiniz (Süre Matrisi İçin)" },
                                            ...SOLUTION_CATEGORIES.map(c => ({
                                                value: c,
                                                label: c
                                            }))
                                        ]}
                                        labelClassName="form-label text-slate-800"
                                    />
                                </div>

                                <div className="form-group">
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className="text-xs font-bold text-gray-700">Öngörülen Kapatma Tarihi</label>
                                        {dueDateCompliance.maxAllowedDate && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setForm(prev => ({ ...prev, dueDate: dueDateCompliance.maxAllowedDate || '' }))}
                                                className="!h-auto !px-1 !py-0.5 text-[11px] font-bold text-primary hover:bg-transparent hover:underline"
                                            >
                                                Azami Tarihi Ata ({dueDateCompliance.maxAllowedDate})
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
                                        <span>Bulgu Takip Prosedürü Süre Matrisine Uyumlu (Azami: {dueDateCompliance.maxDays} gün)</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </SectionCard>
                </div>

                {/* Section 4: Birim Yanıtı & Mutabakat */}
                {!!editFindingId && (
                    <section className="bg-gray-50 p-2 rounded-3xl border border-gray-200">
                        <div className="bg-white p-6 rounded-[22px] shadow-sm space-y-6">
                            <div className="flex flex-col md:flex-row items-center justify-between border-b pb-4 mb-2 gap-4">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-primary/10 rounded-lg">
                                        <MessageSquare size={16} className="text-primary" />
                                    </div>
                                    <h3 className="font-bold text-gray-700">Birim Mutabakatı ve Aksiyon Planı</h3>
                                </div>
                                <div className="flex items-center gap-4 bg-gray-50 px-4 py-3 rounded-xl border border-gray-200 shadow-sm transition-colors hover:border-primary/20 group">
                                    <div className="flex flex-col items-end mr-2 cursor-pointer" onClick={() => setForm({ ...form, isAgreed: false })}>
                                        <span className={`text-[10px] font-bold transition-colors ${form.isAgreed === false ? 'text-red-500' : 'text-gray-400'}`}>Mutabık Değiliz</span>
                                    </div>

                                    <Switch
                                        checked={form.isAgreed === true}
                                        onChange={(checked) => setForm({ ...form, isAgreed: checked })}
                                        activeColor="bg-[#009c45]"
                                    />

                                    <div className="flex flex-col items-start ml-2 cursor-pointer" onClick={() => setForm({ ...form, isAgreed: true })}>
                                        <span className={`text-[10px] font-bold transition-colors ${form.isAgreed ? 'text-[#009c45]' : 'text-gray-400'}`}>Mutabıkız</span>
                                    </div>
                                </div>
                            </div>

                            {form.isAgreed === false && (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in slide-in-from-top-2 duration-300">
                                    <div className="md:col-span-2 space-y-2">
                                        <FormTextarea label="Bulguda Mutabık Olmama Gerekçesi"
                                            className="w-full border-red-100 rounded-xl p-4 text-sm focus:ring-2 focus:ring-red-500/10 focus:border-red-400 transition-all bg-red-50/20"
                                            rows={4}
                                            placeholder="Konu hakkında mutabık olmama gerekçenizi ve dayanaklarınızı detaylı olarak açıklayınız..."
                                            value={form.disagreementReason}
                                            onChange={e => setForm({ ...form, disagreementReason: e.target.value })}
                                        ></FormTextarea>
                                    </div>
                                </div>
                            )}

                            {form.isAgreed === true && (
                                <div className="space-y-8 animate-in slide-in-from-top-2 duration-300">
                                    <div>
                                        <FormTextarea label="Birim Cevabı"
                                            className="w-full border-green-100 rounded-xl p-4 text-sm focus:ring-2 focus:ring-green-500/10 focus:border-green-400 transition-all bg-green-50/20"
                                            rows={3}
                                            placeholder="Bulguya ilişkin açıklamalarınız ve alınacak aksiyonlar..."
                                            value={form.actionPlan}
                                            onChange={e => setForm({ ...form, actionPlan: e.target.value })}
                                        ></FormTextarea>
                                    </div>

                                    <div className="space-y-4">
                                        {/* Dynamic Action List */}
                                        <ActionList
                                            actions={form.actions}
                                            onChange={(newActions) => setForm(prev => ({ ...prev, actions: newActions }))}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Common Evidence Upload for Unit (Available in both Agree/Disagree) */}
                            {form.isAgreed !== null && (
                                <div className="mt-6 border-t pt-6">
                                    <div className="space-y-4">
                                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Birim Kanıtları</label>
                                        <div className="form-group">
                                            <FileUpload
                                                label=""
                                                description="Birim kanıt dosyalarını buraya bırakın veya tıklayarak seçin"
                                                multiple={true}
                                                hideList={true}
                                                onFileSelect={(files) => {
                                                    if (files) handleFileChange({ target: { files } } as any, 'unit');
                                                }}
                                            />
                                        </div>
                                        {unitFiles.length > 0 && (
                                            <div className="space-y-1.5 max-h-24 overflow-y-auto px-1.5 py-1 -mx-1.5 custom-scrollbar">
                                                {unitFiles.map((f, i) => (
                                                    <div key={i} className="flex items-center justify-between text-[10px] bg-gray-50 text-gray-700 p-2 rounded-lg border border-gray-200">
                                                        <span className="truncate max-w-[150px] font-medium">{f.name}</span>
                                                        <Tooltip content="Sil">
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                aria-label="Sil"
                                                                onClick={() => removeFile(i, 'unit')}
                                                                className="h-6 w-6 !p-0 hover:text-red-900 hover:bg-red-50 text-gray-400"
                                                                type="button"
                                                            >
                                                                <Trash2 size={12} />
                                                            </Button>
                                                        </Tooltip>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {form.isAgreed === null && (
                                <div className="py-16 text-center text-gray-400 space-y-3 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200">
                                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm">
                                        <ClipboardCheck size={24} className="opacity-30" />
                                    </div>
                                    <p className="text-xs font-bold tracking-[0.2em]">Mutabakat Durumu Bekleniyor</p>
                                    <p className="text-[10px] italic">Lütfen yukarıdaki butonlardan seçim yapınız</p>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* Section 5: Müfettiş Kanaati */}
                {!!editFindingId && (
                    <SectionCard
                        title="Nihai Müfettiş Görüşü"
                        icon={<CheckCircle2 size={16} />}
                        compact
                        bodyClassName="space-y-4"
                    >
                        <FormTextarea
                            className="w-full border-gray-100 rounded-xl p-4 text-sm focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all bg-emerald-50/10 min-h-[100px]"
                            rows={3}
                            placeholder="Birim yanıtlarının ve aksiyon planlarının yeterliliği hakkındaki nihai müfettiş görüşü..."
                            value={form.finalInspectorOpinion}
                            onChange={e => setForm({ ...form, finalInspectorOpinion: e.target.value })}
                        ></FormTextarea>
                        <div className="flex items-start gap-3 bg-gray-50 p-4 rounded-xl border border-gray-200 text-[11px] leading-relaxed text-gray-600">
                            <Info size={16} className="text-gray-400 shrink-0" />
                            <p className="font-medium">
                                <strong>BİLGİ:</strong> Bu alan, birim tarafından sunulan aksiyon planlarının, tespit edilen riski/bulguyu giderme konusundaki yeterliliğinin müfettiş tarafından <u>değerlendirildiği</u> alandır.
                            </p>
                        </div>
                    </SectionCard>
                )}
            </form>
        </Modal>
    );
};

export default CreateFindingModal;
