'use client';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect } from 'react';
import { 
    FileText, PenTool, ShieldAlert, CheckCircle, 
    Save, Printer, Users, User, AlertTriangle, 
    Plus, Trash2, Clipboard, Info, Activity,
    DollarSign, Briefcase, Lock
} from 'lucide-react';
import Button from '@/components/ui/Button';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import { auditApi } from '@/lib/audit-api';
import { INVESTIGATION_DISCIPLINARY_OPTIONS, getAuditCode, formatDate } from '@/lib/audit-utils';
import { ORG } from '@/lib/org-config';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import Tooltip from '@/components/ui/Tooltip';
import SectionHeader from '@/components/ui/SectionHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { getUserErrorMessage } from '@/lib/error-utils';

const escapeHtml = (value: unknown): string =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

interface InvestigationReportSectionProps {
    status: string;
    auditId: string;
    auditData: any;
    allStaff?: any[];
}

interface Subject {
    name: string;
    title: string;
    role: 'İncelenen' | 'İhbarcı' | 'Bilgisine Başvurulan';
}

const InvestigationReportSection: React.FC<InvestigationReportSectionProps> = ({
    status,
    auditId,
    auditData,
    allStaff = []
}) => {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const isAuditor = checkRole(hasRole, ROLES.AUDITOR_ALL);
    const isLocked = !isAuditor || ['Tamamlandı', 'Raporlandı', 'Onaylandı', 'Kapalı', 'Arşivlendi', 'İptal'].includes(status);
    const [activeTab, setActiveTab] = useState<'metadata' | 'editor' | 'preview'>('metadata');
    
    // Editor State (Drafts)
    const [summary, setSummary] = useState('');
    const [findings, setFindings] = useState('');
    const [opinion, setOpinion] = useState('');
    
    // ACFE Structural Fields
    const [fraudType, setFraudType] = useState(auditData.fraudType || '');
    const [financialImpact, setFinancialImpact] = useState<number | ''>(auditData.financialImpact ? Number(auditData.financialImpact) : '');
    const [currency, setCurrency] = useState(auditData.currency || 'TRY');
    const [disciplinaryDecision, setDisciplinaryDecision] = useState(auditData.disciplinaryAction || 'Karar Bekleniyor');
    
    // Subjects State
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [newSubject, setNewSubject] = useState<Subject>({ name: '', title: '', role: 'İncelenen' });
    
    const [lastSaved, setLastSaved] = useState<string>('');
    const [isSaving, setIsSaving] = useState(false);

    // Load initial data strictly from DB (no sensitive investigation text stored in unencrypted localStorage)
    useEffect(() => {
        setSummary(auditData.investigationSummary || '');
        setFindings(auditData.investigationFindings || '');
        setOpinion(auditData.investigationOpinion || '');

        if (auditData.involvedParties) {
            try {
                const parsed = typeof auditData.involvedParties === 'string'
                    ? JSON.parse(auditData.involvedParties)
                    : auditData.involvedParties;
                setSubjects(Array.isArray(parsed) ? parsed : []);
            } catch (e) {
                console.error("Failed to parse involved parties", e);
                setSubjects([]);
            }
        }
    }, [auditId, auditData]);

    const handleSave = async () => {
        if (isLocked) {
            showToast('Mühürlenmiş veya salt okunur soruşturma raporunda değişiklik yapılamaz.', 'warning');
            return;
        }
        setIsSaving(true);

        // Save structural and report fields directly to Backend DB
        try {
            await auditApi.updateAudit(auditId, {
                fraudType,
                financialImpact: financialImpact === '' ? null : Number(financialImpact),
                currency,
                disciplinaryAction: disciplinaryDecision,
                involvedParties: JSON.stringify(subjects),
                investigationSummary: summary,
                investigationFindings: findings,
                investigationOpinion: opinion
            });

            setLastSaved(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            showToast('Değişiklikler veritabanına güvenle kaydedildi.', 'success');
        } catch (error) {
            console.error('Failed to save investigation metadata', error);
            showToast(getUserErrorMessage(error, 'Veritabanına kaydetme sırasında bir hata oluştu.'), 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const addSubject = () => {
        if (!newSubject.name.trim()) {
            showToast('Lütfen ad soyad bilgisini girin.', 'error');
            return;
        }
        setSubjects([...subjects, newSubject]);
        setNewSubject({ name: '', title: '', role: 'İncelenen' });
        showToast('Kişi başarıyla dosyaya eklendi.', 'success');
    };

    const removeSubject = (index: number) => {
        setSubjects(subjects.filter((_, i) => i !== index));
        showToast('Kişi dosyadan kaldırıldı.', 'success');
    };

    const handleCreateSystemicFinding = () => {
        // Trigger external modal or route logic to create a finding from this investigation
        showToast('Bulgu oluşturma paneline yönlendiriliyorsunuz...', 'info');
        // This relies on the parent component's state, but for now we simulate the interaction:
        const event = new CustomEvent('openFindingModalFromInvestigation', { detail: { auditId } });
        window.dispatchEvent(event);
    };

    // Print / PDF Export Functionality
    const handlePrintPDF = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        const performers = auditData.performers || 'Atanmamış';
        const supervisor = auditData.supervisor || 'Atanmamış';
        const impactTxt = financialImpact ? Number(financialImpact).toLocaleString('tr-TR') + ' ' + currency : 'Yok / Belirsiz';
        
        let subjectsHtml = '';
        if (subjects.length > 0) {
            subjectsHtml = [
                '<div class="section-title">DOSYA İLGİLİLERİ</div>',
                '<table class="subjects-list">',
                '<thead><tr><th>Adı Soyadı</th><th>Ünvanı</th><th>Rolü</th></tr></thead>',
                '<tbody>',
                subjects.map(s => '<tr><td><strong>' + escapeHtml(s.name) + '</strong></td><td>' + escapeHtml(s.title) + '</td><td>' + escapeHtml(s.role) + '</td></tr>').join(''),
                '</tbody></table>'
            ].join('');
        }

        const safeAuditCode = escapeHtml(getAuditCode(auditData, '-'));
        const html = [
            '<html><head><meta charset="UTF-8">',
            '<title>SORUŞTURMA RAPORU - ' + safeAuditCode + '</title>',
            '<style>',
            "@page { size: A4; margin: 12mm; }",
            "body { font-family: Arial, Helvetica, sans-serif; color: #1a1a2e; line-height: 1.5; margin: 0; padding: 0; font-size: 10pt; }",
            ".page-frame { border: 1.5pt solid #0A7A4B; outline: 0.6pt solid #c9a84c; outline-offset: -4pt; padding: 24px 28px; min-height: 265mm; box-sizing: border-box; }",
            ".header { text-align: center; background-color: #0A7A4B; color: #ffffff; border-bottom: 3pt solid #c9a84c; padding: 16px 20px; margin: -24px -28px 24px -28px; }",
            ".header h1 { font-size: 13pt; font-weight: 700; text-transform: uppercase; margin: 0 0 4px 0; letter-spacing: 0.4px; color: #ffffff; }",
            ".header h2 { font-size: 11pt; font-weight: 700; margin: 4px 0 0 0; color: #c9a84c; }",
            ".meta-table { width: 100%; border-collapse: collapse; margin-bottom: 22px; border: 1pt solid #0A7A4B; }",
            ".meta-table td { padding: 7px 10px; border: 0.5pt solid #cbd5e0; font-size: 10pt; font-family: Arial, Helvetica, sans-serif; }",
            ".meta-table td.label { font-weight: 700; background-color: #E6F4EE; color: #064F31; width: 22%; }",
            ".section-title { font-size: 11pt; font-weight: 700; text-transform: uppercase; border-left: 4pt solid #0A7A4B; border-bottom: 0.5pt solid #cbd5e0; padding: 4px 0 4px 10px; margin: 20px 0 10px 0; color: #0A7A4B; }",
            ".text-content { white-space: pre-line; margin-bottom: 18px; text-align: justify; font-size: 10pt; }",
            ".subjects-list { width: 100%; border-collapse: collapse; margin-bottom: 20px; border: 1pt solid #0A7A4B; }",
            ".subjects-list th, .subjects-list td { border: 0.5pt solid #cbd5e0; padding: 7px 10px; text-align: left; font-size: 10pt; font-family: Arial, Helvetica, sans-serif; }",
            ".subjects-list th { background-color: #0A7A4B; color: #ffffff; font-weight: 700; }",
            ".signatures { margin-top: 45px; display: flex; justify-content: space-between; page-break-inside: avoid; }",
            ".signature-block { text-align: center; width: 45%; border: 0.5pt solid #cbd5e0; background-color: #f8fafc; padding: 14px; border-radius: 4px; }",
            ".signature-line { margin-top: 36px; border-top: 0.8pt solid #94a3b8; padding-top: 6px; font-size: 10pt; font-weight: 700; color: #1a1a2e; }",
            '</style></head><body><div class="page-frame">',
            '<div class="header"><div style="text-align: center; margin-bottom: 6px;"><img src="/logo.png" style="max-height: 38px; filter: brightness(0) invert(1);" alt="Logo" onerror="this.style.display=\'none\'" /></div><h1>' + escapeHtml(ORG.companyFullName.toLocaleUpperCase('tr-TR')) + '</h1><h2>' + escapeHtml(ORG.departmentName.toLocaleUpperCase('tr-TR')) + ' - SORUŞTURMA VE İNCELEME RAPORU</h2></div>',
            '<table class="meta-table"><tr><td class="label">Rapor No</td><td>' + safeAuditCode + '</td><td class="label">Tarih</td><td>' + escapeHtml(formatDate(new Date())) + '</td></tr>',
            '<tr><td class="label">Olay Türü</td><td>' + escapeHtml(fraudType || 'Belirtilmedi') + '</td><td class="label">Zarar Tutarı</td><td>' + escapeHtml(impactTxt) + '</td></tr>',
            '<tr><td class="label">Disiplin Durumu</td><td colspan="3"><strong>' + escapeHtml(disciplinaryDecision) + '</strong></td></tr></table>',
            subjectsHtml,
            '<div class="section-title">1. OLAYIN ÖZETİ</div><div class="text-content">' + escapeHtml(summary || '-') + '</div>',
            '<div class="section-title">2. TESPİTLER VE KANITLAR</div><div class="text-content">' + escapeHtml(findings || '-') + '</div>',
            '<div class="section-title">3. KANAAT VE MÜTALAA</div><div class="text-content">' + escapeHtml(opinion || '-') + '</div>',
            '<div class="signatures"><div class="signature-block"><div class="signature-line">' + escapeHtml(performers) + '</div><div style="font-size: 9pt; color: #4a5568;">Soruşturmacı Müfettiş</div></div>',
            '<div class="signature-block"><div class="signature-line">' + escapeHtml(supervisor) + '</div><div style="font-size: 9pt; color: #4a5568;">Gözetim Sorumlusu</div></div></div>',
            '</div><script>window.onload = function() { window.print(); };</script>',
            '</body></html>'
        ].join('\n');

        printWindow.document.write(html);
        printWindow.document.close();
        showToast('Resmi teftiş formatında PDF rapor başarıyla üretildi.', 'success');
    };

    return (
        <div className="rounded-2xl shadow-sm border border-gray-100 overflow-hidden bg-white">
            <SectionHeader
                icon={ShieldAlert}
                title="İnceleme & Soruşturma Raporlama Merkezi"
                rightContent={
                    <div className="flex items-center gap-3">
                        {lastSaved && (
                            <span className="text-[11px] text-emerald-600 font-semibold bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100 flex items-center gap-1">
                                <CheckCircle size={12} />
                                Senkronize ({lastSaved})
                            </span>
                        )}
                        <Button 
                            size="sm" 
                            onClick={handleSave} 
                            disabled={isSaving || isLocked}
                            className="gap-1.5 shadow-sm text-xs font-semibold"
                            leftIcon={isLocked ? <Lock size={14} /> : <Save size={14} />}
                        >
                            {isLocked ? 'Mühürlendi (Salt Okunur)' : (isSaving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet')}
                        </Button>
                    </div>
                }
            />

            {/* Menu Tabs */}
            <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/20">
                <SegmentedTabs
                    tabs={[
                        { id: 'metadata', label: '1. Olay Künyesi & İlgililer', icon: Briefcase },
                        { id: 'editor', label: '2. İnceleme ve Çözümlemeler', icon: PenTool },
                        { id: 'preview', label: '3. Sonuç ve Öneriler', icon: Activity }
                    ]}
                    activeTab={activeTab}
                    onChange={(id) => setActiveTab(id as 'metadata' | 'editor' | 'preview')}
                />
            </div>

            {/* Content Body */}
            <div className="p-6">
                
                {/* STAGE 1: METADATA & SUBJECTS */}
                {activeTab === 'metadata' && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        {/* Analytical Fields */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <AlertTriangle size={14} className="text-amber-500" /> Suistimal Türü
                                </label>
                                <CustomSelect
                                    value={fraudType}
                                    onChange={(val) => setFraudType(val as string)}
                                    options={[
                                        { value: 'Zimmet', label: 'Zimmet' },
                                        { value: 'Bilgi Sızdırma / KVKK', label: 'Bilgi Sızdırma / KVKK' },
                                        { value: 'Çıkar Çatışması', label: 'Çıkar Çatışması' },
                                        { value: 'Rüşvet ve Yolsuzluk', label: 'Rüşvet ve Yolsuzluk' },
                                        { value: 'Taciz / Mobbing', label: 'Taciz / Mobbing' },
                                        { value: 'Operasyonel Hata', label: 'Operasyonel Hata' },
                                        { value: 'Diğer', label: 'Diğer' }
                                    ]}
                                    placeholder="Tür Seçiniz"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <DollarSign size={14} className="text-emerald-500" /> Finansal Etki / Zarar
                                </label>
                                <div className="flex gap-2">
                                    <FormInput
                                        type="number"
                                        placeholder="0.00"
                                        value={financialImpact}
                                        onChange={(e) => setFinancialImpact(e.target.value ? Number(e.target.value) : '')}
                                        className="w-full p-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    />
                                    <div className="w-[100px]">
                                        <CustomSelect
                                            value={currency}
                                            onChange={(val) => setCurrency(val as string)}
                                            options={[
                                                { value: 'TRY', label: 'TRY' },
                                                { value: 'USD', label: 'USD' },
                                                { value: 'EUR', label: 'EUR' }
                                            ]}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <Activity size={14} className="text-rose-500" /> Olası Disiplin Önerisi
                                </label>
                                <CustomSelect
                                    value={disciplinaryDecision}
                                    onChange={(val) => setDisciplinaryDecision(val as string)}
                                    options={INVESTIGATION_DISCIPLINARY_OPTIONS}
                                    placeholder="Disiplin Kararı"
                                />
                            </div>
                        </div>

                        <div className="h-px bg-slate-100 w-full" />

                        {/* Subjects */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                    <Users size={16} className="text-primary" /> Dosya İlgilileri ve İfade Sahipleri
                                </h4>
                            </div>

                            <div className="p-4 border border-slate-100 rounded-2xl bg-slate-50/50">
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                    <div className="md:col-span-1">
                                        <FormInput
                                            type="text"
                                            placeholder="Adı Soyadı"
                                            value={newSubject.name}
                                            onChange={(e) => setNewSubject({...newSubject, name: e.target.value})}
                                            className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                                        />
                                    </div>
                                    <div className="md:col-span-1">
                                        <FormInput
                                            type="text"
                                            placeholder="Ünvan / Birim"
                                            value={newSubject.title}
                                            onChange={(e) => setNewSubject({...newSubject, title: e.target.value})}
                                            className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                                        />
                                    </div>
                                    <div className="md:col-span-1">
                                        <CustomSelect
                                            value={newSubject.role}
                                            onChange={(val) => setNewSubject({...newSubject, role: val as any})}
                                            options={[
                                                { value: 'İncelenen', label: 'İncelenen' },
                                                { value: 'İhbarcı', label: 'İhbarcı' },
                                                { value: 'Bilgisine Başvurulan', label: 'Bilgisine Başvurulan' }
                                            ]}
                                        />
                                    </div>
                                    <div className="md:col-span-1">
                                        <Button onClick={addSubject} className="w-full font-bold shadow-sm" leftIcon={<Plus size={14} />}>
                                            Listeye Ekle
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            {/* Subjects List */}
                            {subjects.length === 0 ? (
                                <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center text-slate-400 text-xs font-semibold">
                                    Dosyaya henüz taraf veya ifade sahibi eklenmedi.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {subjects.map((s, idx) => (
                                        <div key={idx} className="p-3.5 border border-slate-100 rounded-xl bg-white flex justify-between items-center shadow-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-500">
                                                    <User size={16} />
                                                </div>
                                                <div>
                                                    <div className="text-sm font-bold text-slate-800">{s.name}</div>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                                            s.role === 'İncelenen' ? 'bg-red-50 text-red-600' :
                                                            s.role === 'İhbarcı' ? 'bg-blue-50 text-blue-600' :
                                                            'bg-amber-50 text-amber-600'
                                                        }`}>
                                                            {s.role}
                                                        </span>
                                                        <span className="text-[11px] text-slate-500 font-medium">{s.title || 'Ünvan Belirtilmedi'}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <Tooltip content="Listeden Sil">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    aria-label="Listeden Sil"
                                                    onClick={() => removeSubject(idx)}
                                                    className="h-8 w-8 !p-0 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl"
                                                >
                                                    <Trash2 size={16} />
                                                </Button>
                                            </Tooltip>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* STAGE 2: EDITOR CANVAS */}
                {activeTab === 'editor' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl flex gap-3 text-xs text-blue-800 leading-relaxed">
                            <Info size={16} className="shrink-0 mt-0.5 text-blue-500" />
                            <div>
                                <strong>Kurumsal Güvenlik Notu:</strong> Soruşturma metinleri harici bulut servislerine veya yapay zekaya gönderilmez. Zengin metin editöründe kronolojik akışı yapılandırabilirsiniz.
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6">
                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <Clipboard size={14} /> 1. OLAYLAR VE SAVLAR
                                </label>
                                <FormTextarea
                                    value={summary}
                                    onChange={(e) => setSummary(e.target.value)}
                                    placeholder="Soruşturmaya/İncelemeye konu olaylar ve savlar..."
                                    className="w-full min-h-[140px] p-4 text-sm border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-slate-50/30"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <PenTool size={14} /> 2. İNCELEME VE ÇÖZÜMLEMELER
                                </label>
                                <FormTextarea
                                    value={findings}
                                    onChange={(e) => setFindings(e.target.value)}
                                    placeholder="İnceleme yöntemi, elde edilen kanıtlar, yazılı ifadeler ve ulaşılan tespitler..."
                                    className="w-full min-h-[220px] p-4 text-sm border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-slate-50/30"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5">
                                    <CheckCircle size={14} /> 3. SONUÇ VE KANAAT
                                </label>
                                <FormTextarea
                                    value={opinion}
                                    onChange={(e) => setOpinion(e.target.value)}
                                    placeholder="Müfettişin nihai kanaati ve sonuç bölümü..."
                                    className="w-full min-h-[160px] p-4 text-sm border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-slate-50/30"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* STAGE 3: PREVIEW & SYSTEMIC ACTIONS */}
                {activeTab === 'preview' && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        
                        {/* Systemic Finding Trigger */}
                        <div className="p-6 border border-primary/20 rounded-3xl bg-primary/5 flex flex-col md:flex-row items-center justify-between gap-6">
                            <div className="flex gap-4">
                                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-primary shadow-sm border border-primary/10 shrink-0">
                                    <ShieldAlert size={24} />
                                </div>
                                <div>
                                    <div className="text-sm font-bold text-slate-800">Sistemik Zafiyet Tespit Edildi Mi?</div>
                                    <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-lg font-medium">
                                        Eğer bu suistimal olayının temelinde kurumsal bir süreç veya Bilgi Teknolojileri kontrol zafiyeti tespit ettiyseniz, 
                                        bu durumu ilgili birimlere <strong>resmi bir bulgu olarak</strong> raporlamalısınız. 
                                        Personel disiplin süreci tamamlansa dahi, tespit edilen sistemsel zafiyetlerin giderilmesi teftiş süreçlerinin bir gereğidir.
                                    </p>
                                </div>
                            </div>
                            <Button 
                                onClick={handleCreateSystemicFinding} 
                                className="whitespace-nowrap px-6 font-bold shadow-md hover:-translate-y-0.5 transition-transform"
                                leftIcon={<AlertTriangle size={16} />}
                            >
                                Bulgu Oluştur
                            </Button>
                        </div>

                        <div className="h-px bg-slate-100 w-full" />

                        {/* Modern PDF Card Export */}
                        <div className="p-8 border border-slate-200/60 rounded-3xl bg-slate-50 flex flex-col items-center justify-center text-center space-y-4">
                            <div className="w-16 h-16 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-slate-700 shadow-sm">
                                <FileText size={32} />
                            </div>
                            <div>
                                <div className="text-base font-bold text-slate-800">Nihai Raporu Dışa Aktar</div>
                                <p className="text-sm text-slate-500 max-w-md mx-auto mt-2 leading-relaxed font-medium">
                                    Girilen yapısal veriler ve tuval metinleri birleştirilerek, resmi kurul şablonuna 
                                    uygun imzalı PDF dokümanı oluşturulacaktır.
                                </p>
                            </div>
                            
                            <div className="pt-3">
                                <Button 
                                    onClick={handlePrintPDF} 
                                    className="gap-2 px-8 py-3 text-sm font-bold shadow-lg shadow-rose-500/20 bg-rose-600 hover:bg-rose-700 border-none rounded-xl"
                                >
                                    <Printer size={18} />
                                    PDF Raporu Üret & Yazdır
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default InvestigationReportSection;
