import React, { useState, useEffect, useMemo } from 'react';
import { orneklemApi } from '@/lib/orneklem-api';
import { BookOpen, X } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import { ekipApi, type EkipKisisi } from '@/lib/ekip-api';
import { kagitApi, type Kagit } from '@/lib/kagit-api';
import { auditApi, Audit, Finding, CreateFindingDto, SavingsFinanceRule } from '@/lib/audit-api';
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
import { enGecTermin, terminHatasi } from '@/lib/bulgu-suresi';
import { useParametreler } from '@/lib/parametre-api';
import { formatDate } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, surecRiski, type SurecSecimi } from '@/lib/evren';
import { denetimKapali } from '@/lib/denetim-durumu';
import { ozelligi, secimler, useSecenekler } from '@/lib/listeler-api';
import { organizationApi, type Birim } from '@/lib/organization-api';

interface CreateFindingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: (finding?: any) => void;
    preSelectedAuditId?: string | number;
    editFindingId?: string | number;
    /** Düzenlenen bulgu; editFindingId yoksa yeni bulgunun hazır gelen alanları */
    initialFinding?: any;
}

const RISK_SEVIYELERI = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];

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
    const [calismaKagitlari, setCalismaKagitlari] = useState<Kagit[]>([]);

    const [surecler, setSurecler] = useState<SurecSecimi[]>([]);
    const [inspectors, setInspectors] = useState<EkipKisisi[]>([]);
    const [selectedRuleId, setSelectedRuleId] = useState<string>('');
    const [mevzuatKurallari, setMevzuatKurallari] = useState<SavingsFinanceRule[]>([]);

    const kategoriler = useSecenekler('BULGU_KATEGORISI'), kokNedenler = useSecenekler('KOK_NEDEN'), denetimTurleri = useSecenekler('DENETIM_TURU'), birimTurleri = useSecenekler('BIRIM_TURU');
    const [birimler, setBirimler] = useState<Birim[]>([]);
    useEffect(() => {
        if (!isOpen) return;
        organizationApi.birimler().then(setBirimler).catch(() => setBirimler([]));
        orneklemApi.kurallar().then(setMevzuatKurallari).catch(() => showToast('Mevzuat kuralları yüklenemedi.', 'error'));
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
                    rootCause: initialFinding.rootCause || '',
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

    const denetlenenBirim = audits.find(a => String(a.id) === form.auditId)?.auditableUnitId;
    useEffect(() => {
        setSurecler([]);
        if (!isOpen || !denetlenenBirim) return;
        let gecerli = true;
        evrenApi.surecler(denetlenenBirim).then(l => { if (gecerli) setSurecler(l); }).catch(e => showToast(getUserErrorMessage(e, 'Süreçler okunamadı.'), 'error'));
        return () => { gecerli = false; };
    }, [isOpen, denetlenenBirim, showToast]);
    const riskler = surecler.find(s => s.id === form.processId)?.risks ?? [];
    const kontroller = riskler.find(r => r.id === form.riskId)?.controls ?? [];

    useEffect(() => {
        if (!isOpen || !form.auditId) { setCalismaKagitlari([]); return; }
        let gecerli = true;
        kagitApi.liste(form.auditId)
            .then(k => { if (gecerli) setCalismaKagitlari(k.kagitlar); })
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
        // Tespit ve kök neden boş kalır: bunları müfettiş incelemesine göre yazar.
        setForm(prev => ({
            ...prev,
            title: rule.bulgu.baslik,
            risk: rule.riskLevel,
            categories: Array.from(new Set([...prev.categories, ...kategoriler.filter(k => k.aktif && !rule.tur && k.ozellik === 'MEVZUAT').map(k => k.ad)])),
            criteria: [rule.kural, rule.onceki].filter(Boolean).join('\n\n'),
            effect: rule.bulgu.etki,
            inspectorRecommendation: rule.bulgu.oneri,
            regulatoryRisk: !rule.tur,
        }));
        showToast('Başlık, kriter, etki ve öneri kurala göre dolduruldu.', 'info');
    };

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

    // Açıklama isteyen neden "Ad: açıklama" biçiminde tek alanda tutulur.
    const aciklamaliNeden = kokNedenler.find(n => n.ozellik === 'ACIKLAMA' && (form.rootCause === n.ad || form.rootCause.startsWith(`${n.ad}: `)));
    const kokNeden = aciklamaliNeden?.ad ?? form.rootCause;
    const sureler = useParametreler()?.findingPolicy;
    const subeDenetimi = ozelligi(denetimTurleri, selectedAudit?.type) === 'SUBE' || ozelligi(birimTurleri, birimler.find(b => b.name === selectedAudit?.department)?.type) === 'SUBE';
    // Tebliğ edilmiş bulguda süre tebliğ tarihinden sayılır.
    const sureBasi = initialFinding?.notificationDate && editFindingId ? new Date(initialFinding.notificationDate) : undefined;
    const terminUyarisi = sureler ? terminHatasi(sureler, form.dueDate, form.risk, form.solutionCategory, subeDenetimi, sureBasi) : null;
    const enGec = sureler && form.solutionCategory ? enGecTermin(sureler, form.risk, form.solutionCategory, subeDenetimi, sureBasi) : null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (!form.auditId) {
                showToast('Denetim seçin.', 'error');
                setLoading(false);
                return;
            }

            if (terminUyarisi) {
                showToast(terminUyarisi, 'error');
                setLoading(false);
                return;
            }

            const payload: CreateFindingDto = {
                auditId: String(form.auditId),
                title: form.title,
                risk: form.risk,
                description: form.content,
                criteria: form.criteria,
                rootCause: form.rootCause,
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
                            label="İlgili Denetim" required showSearch disabled={!!preSelectedAuditId && 'Bulgu bu denetimin içinden açıldığı için denetim değiştirilemez.'} placeholder="Denetim seçin"
                            value={form.auditId}
                            onChange={val => setForm({ ...form, auditId: val as string, processId: '', riskId: '', controlId: '', workingPaperRef: '' })}
                            options={audits.filter(a => !denetimKapali(a.status) || String(a.id) === form.auditId).map(a => ({ value: String(a.id), label: `${a.auditCode ? `[${a.auditCode}] ` : ''}${a.title}` }))}
                        />
                        <CustomSelect
                            label="Hazır Kural" showSearch
                            value={selectedRuleId}
                            onChange={val => sablonUygula(val as string)}
                            options={[{ value: '', label: 'Kural seçilmedi' }, ...mevzuatKurallari.map(r => ({ value: r.id, label: `${r.code} ${r.title}` }))]}
                        />
                    </div>
                    {kural && <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-700"><strong>{kural.tur ? 'İncelenecek kayıt:' : 'Aykırı sayılan kayıt:'}</strong> {kural.aykirilik}</p>}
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
                        label="Kök Neden" value={kokNeden} onChange={val => setForm({ ...form, rootCause: val as string })}
                        options={[{ value: '', label: 'Seçin' }, ...secimler(kokNedenler, kokNeden)]}
                    />
                    {aciklamaliNeden && (
                        <FormTextarea label="Kök Neden Açıklaması" required rows={2} value={form.rootCause.slice(kokNeden.length + 2)} onChange={e => setForm({ ...form, rootCause: e.target.value ? `${kokNeden}: ${e.target.value}` : kokNeden })} />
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
                        description="Kanıt dosyalarını buraya bırakın ya da tıklayıp seçin"
                        onFileSelect={files => setInspectorFiles(Array.from(files ?? []))}
                    />
                </div>

                <aside className="divide-y divide-slate-200 lg:border-l lg:border-slate-200 lg:pl-8 min-w-0">
                    <Kume ad="Değerlendirme">
                        <CustomSelect label="Risk Seviyesi" value={form.risk} onChange={val => setForm({ ...form, risk: val as string })} options={secenek(RISK_SEVIYELERI)} />
                        <CustomSelect
                            label="Kategoriler" isMulti showSearch placeholder="Seçin"
                            value={form.categories} onChange={val => setForm({ ...form, categories: val as string[] })}
                            options={secimler(kategoriler, ...form.categories)}
                        />
                        <div>
                            <MoneyInput label="Tahmini Finansal Etki" value={form.financialImpact} onChange={e => setForm({ ...form, financialImpact: e.target.value })} />
                            {form.content && !form.financialImpact && (
                                <Button type="button" variant="ghost" size="sm" onClick={metindekiTutar} className="!h-auto !px-0 !py-1 text-xs text-primary hover:!bg-transparent hover:underline">Metindeki tutarı al</Button>
                            )}
                        </div>
                    </Kume>

                    <Kume ad="Çözüm ve Termin">
                        <CustomSelect
                            label="Çözüm Kategorisi" value={form.solutionCategory} onChange={val => setForm(prev => ({ ...prev, solutionCategory: val as string }))}
                            options={secenek(Array.from(new Set([...(sureler?.solutionCategories ?? []), form.solutionCategory].filter(Boolean))), 'Seçin')}
                        />
                        <DatePicker label="Termin Tarihi" value={form.dueDate} onChange={dueDate => setForm({ ...form, dueDate })} error={!!terminUyarisi} />
                        {terminUyarisi && <Alert size="sm" variant="error" title={terminUyarisi} />}
                        {enGec && form.dueDate !== enGec && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(prev => ({ ...prev, dueDate: enGec }))} className="!h-auto !px-0 !py-1 text-xs text-primary hover:!bg-transparent hover:underline">
                                En geç tarihi yaz ({formatDate(enGec)})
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
                        {surecler.length > 0 && (
                            <>
                                <CustomSelect
                                    label="Süreç" showSearch value={form.processId} onChange={val => setForm({ ...form, processId: val as string, riskId: '', controlId: '' })}
                                    options={[{ value: '', label: 'Seçin' }, ...surecler.map(s => ({ value: s.id, label: s.name }))]}
                                />
                                <CustomSelect
                                    label="Risk" showSearch disabled={!form.processId && 'Önce süreç seçin.'} value={form.riskId} onChange={val => setForm({ ...form, riskId: val as string, controlId: '' })}
                                    options={[{ value: '', label: 'Seçin' }, ...riskler.map(r => ({ value: r.id, label: r.name, subtitle: [r.code, surecRiski(r)].filter(Boolean).join(' · ') }))]}
                                />
                                <CustomSelect
                                    label="Kontrol" showSearch disabled={!form.riskId && 'Önce risk seçin.'} value={form.controlId} onChange={val => setForm({ ...form, controlId: val as string })}
                                    options={[{ value: '', label: 'Seçin' }, ...kontroller.map(k => ({ value: k.id, label: k.name, subtitle: k.code }))]}
                                />
                            </>
                        )}
                        <CustomSelect
                            label="Çalışma Kâğıdı" showSearch disabled={!form.auditId && 'Önce denetim seçin.'} value={form.workingPaperRef} onChange={val => setForm({ ...form, workingPaperRef: val as string })}
                            options={[{ value: '', label: 'Seçin' }, ...calismaKagitlari.map(k => ({ value: k.id, label: k.baslik }))]}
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
