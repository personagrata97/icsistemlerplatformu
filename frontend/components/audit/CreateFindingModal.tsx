import React, { useState, useEffect, useMemo } from 'react';
import { BookOpen, X } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import { ekipApi, type EkipKisisi } from '@/lib/ekip-api';
import { auditApi, Audit, Finding, Process, Risk, Control, CreateFindingDto, SavingsFinanceRule, Workpaper } from '@/lib/audit-api';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import DatePicker from '@/components/ui/DatePicker';
import MoneyInput from '@/components/ui/MoneyInput';
import DayanakPenceresi from '@/components/audit/finding/DayanakPenceresi';
import { useAuth } from '@/context/AuthContext';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import ModalFooter from '@/components/ui/ModalFooter';
import { FileUpload } from '@/components/ui/FileUpload';
import { SOLUTION_CATEGORIES, MAX_DAYS_MATRIX, checkDueDateCompliance } from '@/lib/finding-policy';
import { formatDate } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { denetimKapali } from '@/lib/denetim-durumu';

interface CreateFindingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: (finding?: any) => void;
    preSelectedAuditId?: string | number;
    editFindingId?: string | number;
    /** Düzenlenen bulgu; editFindingId yoksa yeni bulgunun hazır gelen alanları */
    initialFinding?: any;
}

const RISK_CATEGORIES = [
    'Operasyonel', 'Finansal', 'Uyum', 'BT', 'İtibar', 'Suistimal', 'Mevzuat',
    'Suç Gelirleri ve Yaptırım', 'Kişisel Veri Güvenliği', 'Bilgi Sistemleri Mevzuatı',
    'Sızma Testi', 'İş Sürekliliği', 'Diğer'
];

const RISK_SEVIYELERI = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];

const KOK_NEDENLER = [
    'Personel Eksikliği / Yetersizliği', 'Süreç / Prosedür Uyumsuzluğu', 'Sistem / Altyapı Yetersizliği', 'Kontrol Ortamının Zafiyeti',
    'Mevzuat Uyumsuzluğu', 'Eğitim / Farkındalık Eksikliği', 'Diğer',
];

const secenek = (degerler: string[], bos?: string) => [...(bos ? [{ value: '', label: bos }] : []), ...degerler.map(d => ({ value: d, label: d }))];

/** Yan sütundaki alan kümesi */
function Kume({ ad, children }: { ad: string; children: React.ReactNode }) {
    return (
        <section className="space-y-3 py-4 first:pt-0 last:pb-0">
            <h4 className="text-kart font-bold text-slate-900">{ad}</h4>
            {children}
        </section>
    );
}

function Isaret({ ad, aciklama, secili, onDegis }: { ad: string; aciklama: string; secili: boolean; onDegis: (secili: boolean) => void }) {
    return (
        <Checkbox
            checked={secili} onChange={onDegis} className="!flex !items-start"
            label={<><span className="block font-semibold">{ad}</span><span className="block text-xs font-normal text-slate-500 mt-0.5">{aciklama}</span></>}
        />
    );
}

const CreateFindingModal: React.FC<CreateFindingModalProps> = ({ isOpen, onClose, onSuccess, preSelectedAuditId, editFindingId, initialFinding }) => {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [dayanakAcik, setDayanakAcik] = useState(false);
    const [loading, setLoading] = useState(false);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [allFindings, setAllFindings] = useState<Finding[]>([]);
    const [inspectorFiles, setInspectorFiles] = useState<File[]>([]);
    const [calismaKagitlari, setCalismaKagitlari] = useState<Workpaper[]>([]);

    // RCM Entegrasyonu Eyaleti
    const [processes, setProcesses] = useState<Process[]>([]);
    const [risks, setRisks] = useState<Risk[]>([]);
    const [controls, setControls] = useState<Control[]>([]);
    const [inspectors, setInspectors] = useState<EkipKisisi[]>([]);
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
            loadInspectors();
            if (initialFinding) {
                setForm({
                    auditId: String(initialFinding.auditId ?? preSelectedAuditId ?? ''),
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
            setInspectors(await ekipApi.kisiler('audit'));
        } catch (error) {
            console.error('Müfettiş listesi yüklenemedi', error);
            setInspectors([]);
        }
    };

    useEffect(() => {
        if (isOpen && form.isRepeatFinding) loadAllFindings();
    }, [isOpen, form.isRepeatFinding]);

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

    /** Mevcut durumda TL ile yazılmış en yüksek tutarı alana getirir; kesin değeri müfettiş yazar. */
    const metindekiTutar = () => {
        const tutarlar = Array.from(form.content.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(?:TL|₺|lira)/gi), m => parseFloat(m[1].replace(/\./g, '').replace(',', '.')));
        if (tutarlar.length === 0) {
            showToast('Mevcut Durum metninde TL ile yazılmış bir tutar bulunamadı.', 'warning');
            return;
        }
        setForm(prev => ({ ...prev, financialImpact: String(Math.max(...tutarlar)) }));
        showToast('Metindeki en yüksek tutar yazıldı. Finansal etkiyi karşıladığını kontrol edin.', 'info');
    };

    const sablonUygula = (ruleId: string) => {
        setSelectedRuleId(ruleId);
        const rule = mevzuatKurallari.find(r => r.id === ruleId);
        if (!rule) return;
        const { previousPeriod: onceki, currentPeriod: guncel } = rule.periodComparison;
        setForm(prev => ({
            ...prev,
            title: `[${rule.code}] ${rule.findingTemplate.title}`,
            risk: rule.riskLevel,
            categories: Array.from(new Set([...prev.categories, 'Mevzuat', 'Uyum', 'Operasyonel'])),
            criteria: `${rule.findingTemplate.criteria}\n\n• ${onceki.periodLabel}: ${onceki.thresholdSummary}\n• ${guncel.periodLabel}: ${guncel.thresholdSummary}`,
            content: `${rule.findingTemplate.conditionTemplate}\n\nKontrol Edilen Dönemsel Değişkenler:\n${rule.variables.map(v => `- ${v}`).join('\n')}\n\nAykırılık Kuralı: ${rule.formulaSummary}`,
            rootCause: rule.findingTemplate.rootCause,
            effect: rule.findingTemplate.effect,
            inspectorRecommendation: rule.findingTemplate.recommendation,
            regulatoryRisk: true,
        }));
        showToast(`"${rule.code}" şablonu bulgu alanlarına aktarıldı.`, 'info');
    };

    const cozumKategorisiSec = (cat: string) => setForm(prev => {
        const enFazla = MAX_DAYS_MATRIX[prev.risk]?.[cat];
        let dueDate = prev.dueDate;
        if (enFazla !== undefined && !dueDate) {
            const d = new Date();
            d.setDate(d.getDate() + enFazla);
            dueDate = d.toISOString().split('T')[0];
        }
        return { ...prev, solutionCategory: cat, dueDate };
    });

    const etiketEkle = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const etiket = e.currentTarget.value.trim();
        if (etiket && !form.tags.includes(etiket)) setForm({ ...form, tags: [...form.tags, etiket] });
        e.currentTarget.value = '';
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
                showToast('Denetim seçin.', 'error');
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

    const kural = mevzuatKurallari.find(r => r.id === selectedRuleId);
    const mufettisler = inspectors.filter(m => m.isActive).map(m => ({ value: String(m.id), label: m.displayName }));

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={editFindingId ? 'Bulguyu Düzenle' : 'Yeni Bulgu'}
            altBaslik={editFindingId && initialFinding?.code}
            size="2xl"
            isBusy={loading}
            footer={<ModalFooter onCancel={onClose} submitType="submit" submitForm="createFindingForm" submitText="Kaydet" loading={loading} />}
        >
            <form id="createFindingForm" onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-6 lg:gap-8">
                <div className="space-y-5 min-w-0">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <CustomSelect
                            label="İlgili Denetim" required showSearch disabled={!!preSelectedAuditId} placeholder="Denetim seçin"
                            value={form.auditId}
                            onChange={val => setForm({ ...form, auditId: val as string, processId: '', riskId: '', controlId: '', workingPaperRef: '' })}
                            options={audits.filter(a => !denetimKapali(a.status) || String(a.id) === form.auditId).map(a => ({ value: String(a.id), label: `${a.code ? `[${a.code}] ` : ''}${a.title}` }))}
                        />
                        <CustomSelect
                            label="Kural Şablonu" showSearch
                            value={selectedRuleId}
                            onChange={val => sablonUygula(val as string)}
                            options={[{ value: '', label: 'Şablon kullanma' }, ...mevzuatKurallari.map(r => ({ value: r.id, label: `[${r.code}] ${r.title}` }))]}
                        />
                    </div>
                    {kural && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {[kural.periodComparison.previousPeriod, kural.periodComparison.currentPeriod].map((donem, sira) => (
                                <div key={donem.periodLabel} className={`p-3 rounded-lg border ${sira ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                                    <div className="font-bold mb-0.5">{donem.periodLabel}</div>
                                    {donem.thresholdSummary}
                                </div>
                            ))}
                        </div>
                    )}
                    <FormInput label="Bulgu Başlığı" required placeholder="Bulguyu tek cümleyle özetleyin" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                    <FormTextarea
                        label="Mevcut Durum" required rows={7}
                        placeholder="Ne tespit edildi? İncelenen örneklemi, sayıları ve tutarları yazın."
                        value={form.content} onChange={e => setForm({ ...form, content: e.target.value })}
                    />
                    <FormTextarea
                        label="Kriter" rows={5}
                        labelAction={yetkili('DOCUMENT:VIEW') && <Button type="button" size="sm" variant="ghost" className="-mt-1.5" leftIcon={<BookOpen size={14} />} onClick={() => setDayanakAcik(true)}>Dayanak Bul</Button>}
                        placeholder="Olması gereken nedir? İlgili mevzuat, yönetmelik ya da prosedür maddesini yazın."
                        value={form.criteria} onChange={e => setForm({ ...form, criteria: e.target.value })}
                    />
                    <CustomSelect
                        label="Kök Neden" value={form.rootCause} onChange={val => setForm({ ...form, rootCause: val as string })}
                        options={secenek(form.rootCause && !KOK_NEDENLER.includes(form.rootCause) ? [form.rootCause, ...KOK_NEDENLER] : KOK_NEDENLER, 'Seçin')}
                    />
                    {form.rootCause === 'Diğer' && (
                        <FormTextarea label="Kök Neden Açıklaması" required rows={2} value={form.otherDescription} onChange={e => setForm({ ...form, otherDescription: e.target.value })} />
                    )}
                    <FormTextarea
                        label="Etki" rows={3}
                        placeholder="Bu durum neye yol açtı ya da açabilir?"
                        value={form.effect} onChange={e => setForm({ ...form, effect: e.target.value })}
                    />
                    <FormTextarea
                        label="Müfettiş Önerisi" rows={3}
                        placeholder="Birimden beklenen aksiyonu yazın."
                        value={form.inspectorRecommendation} onChange={e => setForm({ ...form, inspectorRecommendation: e.target.value })}
                    />
                    <FileUpload
                        label={editFindingId ? 'Yeni Kanıtlar' : 'Kanıtlar'}
                        description="Kanıt dosyalarını buraya bırakın veya tıklayarak seçin"
                        onFileSelect={files => setInspectorFiles(Array.from(files ?? []))}
                    />
                </div>

                <aside className="divide-y divide-slate-200 lg:border-l lg:border-slate-200 lg:pl-8 min-w-0">
                    <Kume ad="Değerlendirme">
                        <CustomSelect label="Risk Seviyesi" value={form.risk} onChange={val => setForm({ ...form, risk: val as string })} options={secenek(RISK_SEVIYELERI)} />
                        <CustomSelect
                            label="Kategoriler" isMulti showSearch placeholder="Seçin"
                            value={form.categories} onChange={val => setForm({ ...form, categories: val as string[] })}
                            options={secenek(Array.from(new Set([...RISK_CATEGORIES, ...form.categories])))}
                        />
                        <div>
                            <MoneyInput label="Tahmini Finansal Etki" value={form.financialImpact} onChange={e => setForm({ ...form, financialImpact: e.target.value })} />
                            {form.content && !form.financialImpact && (
                                <Button type="button" variant="ghost" size="sm" onClick={metindekiTutar} className="!h-auto !px-0 !py-1 text-xs text-primary hover:!bg-transparent hover:underline">Metindeki tutarı al</Button>
                            )}
                        </div>
                    </Kume>

                    <Kume ad="Çözüm ve termin">
                        <CustomSelect label="Çözüm Kategorisi" value={form.solutionCategory} onChange={val => cozumKategorisiSec(val as string)} options={secenek([...SOLUTION_CATEGORIES], 'Seçin')} />
                        <DatePicker label="Termin Tarihi" value={form.dueDate} onChange={dueDate => setForm({ ...form, dueDate })} error={!dueDateCompliance.isValid} />
                        {!dueDateCompliance.isValid && dueDateCompliance.error && <Alert size="sm" variant="error" title={dueDateCompliance.error} />}
                        {dueDateCompliance.isValid && dueDateCompliance.warning && <Alert size="sm" variant="warning" title={dueDateCompliance.warning} />}
                        {dueDateCompliance.maxAllowedDate && form.dueDate !== dueDateCompliance.maxAllowedDate && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(prev => ({ ...prev, dueDate: dueDateCompliance.maxAllowedDate || '' }))} className="!h-auto !px-0 !py-1 text-xs text-primary hover:!bg-transparent hover:underline">
                                En geç tarihi yaz ({formatDate(dueDateCompliance.maxAllowedDate)})
                            </Button>
                        )}
                    </Kume>

                    <Kume ad="Nitelikler">
                        <Isaret ad="İdari yaptırım riski" aciklama="Yasal ya da idari yaptırım doğurabilir" secili={form.regulatoryRisk} onDegis={regulatoryRisk => setForm(prev => ({ ...prev, regulatoryRisk }))} />
                        <Isaret ad="Denetim esnasında giderildi" aciklama="Onaydan sonra birime tebliğ edilmez" secili={form.resolvedDuringAudit} onDegis={resolvedDuringAudit => setForm(prev => ({ ...prev, resolvedDuringAudit }))} />
                        <Isaret ad="Tekrarlayan bulgu" aciklama="Önceki denetimlerde de tespit edilmişti" secili={form.isRepeatFinding} onDegis={isRepeatFinding => setForm(prev => ({ ...prev, isRepeatFinding, relatedFindingId: isRepeatFinding ? prev.relatedFindingId : '' }))} />
                        {form.isRepeatFinding && (
                            <CustomSelect
                                label="Önceki Bulgu" showSearch value={form.relatedFindingId} onChange={val => setForm({ ...form, relatedFindingId: val as string })}
                                options={[{ value: '', label: 'Seçin' }, ...allFindings.filter(f => String(f.id) !== String(editFindingId ?? '')).map(f => ({ value: String(f.id), label: `${f.code ? `[${f.code}] ` : ''}${f.title}` }))]}
                            />
                        )}
                    </Kume>

                    <Kume ad="Sorumlular">
                        <CustomSelect
                            label="Sorumlu Müfettiş" showSearch value={form.assignedUserId}
                            onChange={val => setForm(prev => ({ ...prev, assignedUserId: val as string, reviewerId: prev.reviewerId === val ? '' : prev.reviewerId }))}
                            options={[{ value: '', label: 'Atanmadı' }, ...mufettisler]}
                        />
                        <CustomSelect
                            label="İnceleyen Müfettiş" showSearch value={form.reviewerId} onChange={val => setForm({ ...form, reviewerId: val as string })}
                            options={[{ value: '', label: 'Atanmadı' }, ...mufettisler.filter(m => m.value !== form.assignedUserId)]}
                        />
                    </Kume>

                    <Kume ad="Bağlantılar">
                        {processes.length > 0 && (
                            <>
                                <CustomSelect
                                    label="Süreç" showSearch value={form.processId} onChange={val => setForm({ ...form, processId: val as string, riskId: '', controlId: '' })}
                                    options={[{ value: '', label: 'Seçin' }, ...processes.map(p => ({ value: p.id, label: p.name }))]}
                                />
                                <CustomSelect
                                    label="Risk" showSearch disabled={!form.processId} value={form.riskId} onChange={val => setForm({ ...form, riskId: val as string, controlId: '' })}
                                    options={[{ value: '', label: 'Seçin' }, ...risks.map(r => ({ value: r.id, label: `${r.code ? `[${r.code}] ` : ''}${r.name} (${r.level})` }))]}
                                />
                                <CustomSelect
                                    label="Kontrol" showSearch disabled={!form.riskId} value={form.controlId} onChange={val => setForm({ ...form, controlId: val as string })}
                                    options={[{ value: '', label: 'Seçin' }, ...controls.map(c => ({ value: c.id, label: `${c.code ? `[${c.code}] ` : ''}${c.name}` }))]}
                                />
                            </>
                        )}
                        <CustomSelect
                            label="Çalışma Kâğıdı" showSearch disabled={!form.auditId} value={form.workingPaperRef} onChange={val => setForm({ ...form, workingPaperRef: val as string })}
                            options={[{ value: '', label: 'Seçin' }, ...calismaKagitlari.map(k => ({ value: String(k.id), label: k.title || k.filename || 'Adsız çalışma kâğıdı' }))]}
                        />
                        <FormInput label="Etiketler" placeholder="Yazıp Enter'a basın" onKeyDown={etiketEkle} />
                        {form.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {form.tags.map(etiket => (
                                    <span key={etiket} className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary pl-2.5 pr-1 py-0.5 rounded-full font-semibold">
                                        {etiket}
                                        <button type="button" aria-label={`${etiket} etiketini çıkar`} onClick={() => setForm({ ...form, tags: form.tags.filter(t => t !== etiket) })} className="p-1 rounded-full hover:text-red-500"><X size={12} /></button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </Kume>
                </aside>
            </form>
            {dayanakAcik && (
                <DayanakPenceresi
                    bulguMetni={`${form.title} ${form.content}`} onClose={() => setDayanakAcik(false)}
                    onEkle={metin => setForm(f => ({ ...f, criteria: [f.criteria.trim(), metin].filter(Boolean).join('\n\n') }))}
                />
            )}
        </Modal>
    );
};

export default CreateFindingModal;
