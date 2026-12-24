'use client';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';

import { useState, useEffect } from 'react';
import { FileText, AlertCircle, MessageSquare, ClipboardCheck, Users, Upload, History as HistoryIcon, Paperclip, PenTool, Activity } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import WorkpaperList from '@/components/audit/WorkpaperList';
import { getAuditCode } from '@/lib/audit-utils';
import { extractDownloadFileName, sanitizeTurkishFileName } from '@/lib/export-utils';
import { auditApi, Finding, AuditStaff, API_BASE_URL, type DenetimAkisi } from '@/lib/audit-api';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useAuditTitle } from '@/context/AuditTitleContext';
import CreateFindingModal from '@/components/audit/CreateFindingModal';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import EmptyState from '@/components/ui/EmptyState';
import DenetimIslemleri from '@/components/audit/DenetimIslemleri';
import FindingDetailModal from '@/components/modals/FindingDetailModal';
import CustomSelect from '@/components/ui/CustomSelect';
import LoadingState from '@/components/ui/LoadingState';
import ConfirmModal from '@/components/ConfirmModal';
import TestSteps from '@/components/audit/TestSteps';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { BackButton } from '@/components/ui/BackButton';
import IndependenceQuickPanel from '@/components/audit/IndependenceQuickPanel';
import { FileUpload } from '@/components/ui/FileUpload';
import { exportAuditToPdf } from '@/lib/pdf-export';

// Modular Detail Components
import AuditDetailHeader from '@/components/audit/detail/AuditDetailHeader';
import AuditWorkflowStepper from '@/components/audit/detail/AuditWorkflowStepper';
import AuditInformationGrid from '@/components/audit/detail/AuditInformationGrid';
import AuditOpinionSection from '@/components/audit/detail/AuditOpinionSection';
import AuditReportSection from '@/components/audit/detail/AuditReportSection';
import InvestigationReportSection from '@/components/audit/detail/InvestigationReportSection';
import AuditOverviewTab from '@/components/audit/detail/AuditOverviewTab';
import AuditFindingsTab from '@/components/audit/detail/AuditFindingsTab';
import AuditAttachmentsTab from '@/components/audit/detail/AuditAttachmentsTab';
import AuditTeamTab, { type EkipUyesi } from '@/components/audit/detail/AuditTeamTab';
import type { IslemKaydi } from '@/lib/logs-api';
import AuditHistoryTab from '@/components/audit/detail/AuditHistoryTab';
import AuditTimesheetTab from '@/components/audit/detail/AuditTimesheetTab';
import CommunicationTimeline from '@/components/audit/communication/CommunicationTimeline';
import ComposeLetterModal from '@/components/audit/communication/ComposeLetterModal';
import MeetingMinutesModal from '@/components/audit/communication/MeetingMinutesModal';
import AuditPlanningTab from '@/components/audit/detail/AuditPlanningTab';
import AuditProgramTab from '@/components/audit/detail/AuditProgramTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import useUrlTab from '@/hooks/useUrlTab';
import { istek } from '@/lib/http';
import { takvimApi } from '@/lib/takvim-api';
import { DENETIM, denetimKapali } from '@/lib/denetim-durumu';
import { dosyaBoyutu } from '@/lib/format-utils';


interface Attachment {
    id: string;
    name: string;
    type: string;
    description?: string;
    uploadedBy: string;
    uploadedAt: string;
    size: string;
    _category?: string;
}


const opinionOptions = [
    { value: "Olumlu - Etkin", label: "Olumlu (Etkin)", subtitle: "Kontroller etkin, riskler yeterli düzeyde yönetiliyor", className: "text-green-700 bg-green-50" },
    { value: "Olumlu - Güçlü", label: "Olumlu (Güçlü)", subtitle: "Kontroller güçlü, iyileştirme fırsatları minimal", className: "text-green-700 bg-green-50" },
    { value: "Gelişime Açık - Orta", label: "Gelişime Açık (Orta)", subtitle: "Orta düzeyde eksiklik, izleme gerekiyor", className: "text-yellow-700 bg-yellow-50" },
    { value: "Gelişime Açık - Önemli", label: "Gelişime Açık (Önemli)", subtitle: "Önemli eksiklikler, yönetim eylemi gerekli", className: "text-yellow-700 bg-yellow-50" },
    { value: "Yetersiz - Zayıf", label: "Yetersiz (Zayıf)", subtitle: "Kontroller zayıf, ciddi riskler mevcut", className: "text-red-700 bg-red-50" },
    { value: "Yetersiz - Kritik", label: "Yetersiz (Kritik)", subtitle: "Acil müdahale gerektiren kritik zayıflıklar", className: "text-red-700 bg-red-50" },
    { value: "Görüş Bildirilemedi", label: "Görüş Bildirilemedi", subtitle: "Kapsam kısıtlaması veya yetersiz kanıt", className: "text-gray-700 bg-gray-50" }
];

const RAPOR_ASAMALARI: string[] = [DENETIM.INCELEMEDE, DENETIM.MUDURDE, DENETIM.TAMAMLANDI];

const SEKMELER = [
    'overview', 'planning', 'team', 'audit_program', 'field_work', 'attachments', 'findings', 'communications', 'report', 'history',
] as const;

function AuditDetailPageContent({ params }: { params: { id: string } }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const { setTitle, setSubtitle } = useAuditTitle();
    const id = params.id as string;

    const gozetimYetkisi = yetkili('AUDIT:FINDING_SUPERVISE');
    // Determine back URL
    const backUrl = searchParams.get('from') || '/audit/audits';

    const [duration, setDuration] = useState(0);
    const [actualDuration, setActualDuration] = useState(0);
    const [activeTab, setActiveTab] = useUrlTab(SEKMELER, 'overview');
    const [loading, setLoading] = useState(true);


    // Independence States

    // Modal States
    const [showFindingModal, setShowFindingModal] = useState(false);
    const [showViewFindingModal, setShowViewFindingModal] = useState(false);
    const [selectedFinding, setSelectedFinding] = useState<any>(null);
    const [showAttachmentModal, setShowAttachmentModal] = useState(false);
    const [showReportAttachmentModal, setShowReportAttachmentModal] = useState(false);
    const [showUploadFinalModal, setShowUploadFinalModal] = useState(false);
    // Unified Confirmation State
    const [confirmation, setConfirmation] = useState<{
        isOpen: boolean;
        type: 'DELETE_ATTACHMENT' | null;
        data: any;
        title: string;
        message: string;
    }>({ isOpen: false, type: null, data: null, title: '', message: '' });

    // Data States - FROM API
    const [auditData, setAuditData] = useState<any>(null);
    const [findings, setFindings] = useState<Finding[]>([]);
    const [ekip, setEkip] = useState<EkipUyesi[]>([]);
    const [okunamadi, setOkunamadi] = useState('');
    const [akis, setAkis] = useState<DenetimAkisi | null>(null);
    /** Ekip ya da beyan değişince akış engelleri yeniden okunur */
    const [akisSurumu, setAkisSurumu] = useState(0);
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [reportAttachments, setReportAttachments] = useState<Attachment[]>([]);
    const [auditLogs, setAuditLogs] = useState<IslemKaydi[]>([]);

    // Communication & Meetings State
    const [communications, setCommunications] = useState<any[]>([]);
    const [meetings, setMeetings] = useState<any[]>([]);
    const [showComposeModal, setShowComposeModal] = useState(false);
    const [composeDefaultType, setComposeDefaultType] = useState<string>('ASSIGNMENT_LETTER');
    const [showMeetingModal, setShowMeetingModal] = useState(false);
    const [editingCommunication, setEditingCommunication] = useState<any>(null);
    const [editingMeeting, setEditingMeeting] = useState<any>(null);

    // New State for Staff Selection
    const [allStaff, setAllStaff] = useState<AuditStaff[]>([]);

    // Opinion & Report States
    const [selectedOpinion, setSelectedOpinion] = useState('');
    const [finalReportFile, setFinalReportFile] = useState<File | null>(null);
    const [newAttachment, setNewAttachment] = useState({ name: '', description: '', file: null as File | null });
    const [newReportAttachment, setNewReportAttachment] = useState({ name: '', description: '', file: null as File | null, category: 'Açılış Tutanağı' });

    const [showEditAuditModal, setShowEditAuditModal] = useState(false);
    const [pendingActionConfirm, setPendingActionConfirm] = useState<{ title: string; message: string; onConfirm: () => Promise<void> } | null>(null);
    // Load data from API
    useEffect(() => {
        const handleOpenFindingModal = (e: any) => {
            if (e.detail?.auditId === id) {
                setSelectedFinding(null);
                setShowFindingModal(true);
                setActiveTab('findings'); // Bulgu sekmesine geçir
            }
        };
        window.addEventListener('openFindingModalFromInvestigation', handleOpenFindingModal);

        loadData();
        return () => {
            window.removeEventListener('openFindingModalFromInvestigation', handleOpenFindingModal);
        };
    }, [id, user?.id]);

    const loadData = async (tamEkran = true) => {
        if (tamEkran) setLoading(true);
        try {
            // Fetch audit by ID
            const audit = await auditApi.getAuditById(id);

            // Get Staff List for Team Selection
            try {
                const staffList = await auditApi.getStaff();
                setAllStaff(Array.isArray(staffList) ? staffList : (staffList?.items || staffList?.data || []));
            } catch (e) { console.error('Staff fetch error', e); }

            try {
                setEkip((await auditApi.getAuditTeam(id))?.members || []);
            } catch (e) { console.error('Denetim ekibi okunamadı:', e); }

            if (audit && audit.id) {
                const resolvedCode = getAuditCode(audit);
                setAuditData({
                    ...audit,
                    code: resolvedCode,
                    progress: audit.progress || 0,
                });
                setTitle(audit.title || 'Denetim Detayı');
                setSubtitle(`${resolvedCode}${audit.type ? ` • ${audit.type}` : ''}`);

                if (audit.plannedStartDate && audit.plannedEndDate) takvimApi.isGunu(audit.plannedStartDate, audit.plannedEndDate).then(setDuration).catch(() => setDuration(0));
                if (audit.actualStartDate) {
                    const end = audit.actualEndDate || new Date().toISOString();
                    takvimApi.isGunu(audit.actualStartDate, end).then(setActualDuration).catch(() => setActualDuration(0));
                }

                try {
                    const wpFiles = await auditApi.getWorkpapers(id);
                    const wpArray = Array.isArray(wpFiles) ? wpFiles : [];
                    
                    const REPORT_CATEGORIES = ['Rapor Eki', 'Açılış Tutanağı', 'Kapanış Tutanağı', 'Bulgu Kanıtı', 'Nihai Rapor'];
                    const mapWp = (w: any) => ({
                        id: w.id,
                        name: w.title || w.filename || 'İsimsiz Dosya',
                        type: w.fileType || 'Dosya',
                        description: w.category || '',
                        uploadedBy: w.preparer?.displayName || w.preparer?.username || 'Sistem',
                        uploadedAt: (() => {
                            const dateStr = w.preparedAt || w.created_at || w.createdAt || w.updated_at || w.updatedAt;
                            if (!dateStr) return '-';
                            try {
                                const parts = String(dateStr).split('T')[0].split('-');
                                if (parts.length === 3) {
                                    return `${parts[2]}.${parts[1]}.${parts[0]}`;
                                }
                                return String(dateStr).split('T')[0];
                            } catch (e) {
                                return '-';
                            }
                        })(),
                        size: dosyaBoyutu(w.size),
                        url: w.url || '',
                        _category: w.category || ''
                    });
                    const allMapped = wpArray.map(mapWp);
                    setAttachments(allMapped.filter(a => !REPORT_CATEGORIES.includes(a._category)));
                    setReportAttachments(allMapped.filter(a => REPORT_CATEGORIES.includes(a._category)));
                } catch (e) {
                    console.error('Workpaper parse error:', e);
                    setAttachments([]);
                }

                // Set opinion
                setSelectedOpinion(audit.opinion || '');

                // Set findings
                setFindings(audit.findings || []);

                // Fetch communications and meetings
                try {
                    const comms = await auditApi.getAuditCommunications(id);
                    setCommunications(Array.isArray(comms) ? comms : []);
                    const mtgs = await auditApi.getAuditMeetings(id);
                    setMeetings(Array.isArray(mtgs) ? mtgs : []);
                } catch (e) {
                    console.error('Failed to load communications/meetings:', e);
                }
            } else {
                setAuditData(null);
            }

            // Fetch logs for this audit from specific history endpoint to include findings, workpapers, etc.
            const historyLogs = await auditApi.getAuditHistory(id as string);
            setAuditLogs(Array.isArray(historyLogs) ? historyLogs : []);

        } catch (error) {
            console.error('Load error:', error);
            setAuditData(null);
            setOkunamadi(getUserErrorMessage(error, 'Denetim okunamadı.'));
        } finally {
            setLoading(false);
            setAkisSurumu(s => s + 1);
        }
    };

    // Geçmişi sunucu yazar; ekranda yapılan her değişiklikten sonra yeniden okunur.
    const gecmisiYenile = async () => {
        try {
            const kayitlar = await auditApi.getAuditHistory(id as string);
            setAuditLogs(Array.isArray(kayitlar) ? kayitlar : []);
        } catch (error) {
            console.error('Denetim geçmişi okunamadı:', error);
        }
    };

    const handleExport = () => {
        if (!auditData) return;
        exportAuditToPdf(auditData, findings);
        showToast('Belge indirildi.', 'success');
    };

    const handleDownloadWorkpaper = async (wp: any) => {
        try {
            showToast('Dosya indiriliyor...', 'info');
            const res = await istek(`${API_BASE_URL}/audit/workpapers/${wp.id}/download`);
            if (!res.ok) throw new Error('Dosya indirilemedi');
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = extractDownloadFileName(
                res.headers.get('content-disposition'),
                wp.filename || wp.title || 'Çalışma Kağıdı'
            );
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            showToast('Dosya başarıyla indirildi', 'success');
        } catch (e) {
            console.error('Download error:', e);
            showToast(getUserErrorMessage(e, 'Dosya indirme başarısız'), 'error');
        }
    };

    const handleEditFinding = (finding: any) => {
        setSelectedFinding(finding);
        setShowFindingModal(true);
    };

    const handleDeleteMeeting = (meeting: any) => {
        setPendingActionConfirm({
            title: 'Toplantı Kaydını Sil',
            message: 'Bu toplantıyı silmek istediğinize emin misiniz?',
            onConfirm: async () => {
                try {
                    await auditApi.deleteAuditMeeting(id, meeting.id);
                    setMeetings(prev => prev.filter(m => m.id !== meeting.id));
                    showToast('Toplantı kaydı silindi.', 'success');
                } catch (error) {
                    console.error('Failed to delete meeting:', error);
                    showToast(getUserErrorMessage(error, 'Toplantı silinirken bir hata oluştu.'), 'error');
                }
            }
        });
    };

    const handleSaveOpinion = async () => {
        if (!selectedOpinion) {
            showToast('Lütfen bir görüş türü seçiniz', 'warning');
            return;
        }
        try {
            await auditApi.updateAudit(id, { opinion: selectedOpinion });
            setAuditData((prev: any) => ({ ...prev, opinion: selectedOpinion }));
            gecmisiYenile();
            showToast('Denetim görüşü başarıyla kaydedildi', 'success');
        } catch (error) {
            console.error('Opinion save error:', error);
            showToast(getUserErrorMessage(error, 'Görüş kaydedilirken hata oluştu'), 'error');
        }
    };

    const handleViewFinding = async (finding: Finding) => {
        try {
            const fullFinding = await auditApi.getFinding(String(finding.id));
            setSelectedFinding(fullFinding || finding);
        } catch (e) {
            setSelectedFinding(finding);
        } finally {
            setShowViewFindingModal(true);
        }
    };

    // Upload Final Report
    const handleUploadFinalReport = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!auditData || !finalReportFile) return;

        try {
            await auditApi.uploadWorkpaper(id, finalReportFile, 'Nihai Rapor');

            gecmisiYenile();
            showToast('İmzalı rapor başarıyla yüklendi', 'success');
            setShowUploadFinalModal(false);
            setFinalReportFile(null);
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Rapor yüklenirken hata oluştu'), 'error');
        }
    };

    // Add Attachment
    const handleAddAttachment = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!auditData || !newAttachment.file) return;

        try {
            const category = newAttachment.description ? `Ek: ${newAttachment.description}` : 'Genel';
            await auditApi.uploadWorkpaper(id, newAttachment.file, category);

            gecmisiYenile();
            showToast('Çalışma kâğıdı yüklendi', 'success');
            setShowAttachmentModal(false);
            setNewAttachment({ name: '', description: '', file: null });
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Dosya yüklenirken hata oluştu'), 'error');
        }
    };

    // Add Report Attachment
    const handleAddReportAttachment = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!auditData || !newReportAttachment.file) return;

        try {
            await auditApi.uploadWorkpaper(id, newReportAttachment.file, newReportAttachment.category);

            gecmisiYenile();
            showToast('Rapor eki yüklendi', 'success');
            setShowReportAttachmentModal(false);
            setNewReportAttachment({ name: '', description: '', file: null, category: 'Açılış Tutanağı' });
            loadData();
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Rapor eki yüklenirken hata oluştu'), 'error');
        }
    };

    // Delete Attachment
    const handleDeleteAttachment = (att: Attachment) => {
        setConfirmation({
            isOpen: true,
            type: 'DELETE_ATTACHMENT',
            data: att,
            title: 'Çalışma Kâğıdını Sil',
            message: 'Bu çalışma kâğıdını silmek istediğinize emin misiniz?'
        });
    };

    const confirmDeleteAttachment = async (att: Attachment) => {
        try {
            await auditApi.deleteWorkpaper(att.id);
            gecmisiYenile();
            showToast(`${att.name} silindi`, 'success');
            loadData(); // Gerçek veriyi veritabanından yenile
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Ek silinirken hata oluştu'), 'error');
        }
    };

    // Generate PDF Report
    const handleGeneratePDF = async () => {
        if (!auditData) return;
        try {
            exportAuditToPdf(auditData, findings);
            showToast('PDF rapor oluşturuldu', 'success');
        } catch (error) {
            showToast(getUserErrorMessage(error, 'PDF oluşturulurken hata oluştu'), 'error');
        }
    };

    // Word Raporu Oluştur (Kurumsal Şablon)
    const handleGenerateWord = async () => {
        if (!auditData) return;
        try {
            showToast('Word raporu oluşturuluyor...', 'info');
            const response = await auditApi.generateWordReport(id);
            if (response && response.id) {
                const blob = await auditApi.downloadReport(response.id);
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = response.downloadFileName || `Denetim Raporu - ${sanitizeTurkishFileName(auditData.code || 'Taslak')}.docx`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
            }
            showToast('Word (.docx) rapor indirildi. Ayrıca Raporlar geçmişinde de bulabilirsiniz.', 'success');
        } catch (error) {
            console.error('Word report error:', error);
            showToast(getUserErrorMessage(error, 'Word raporu oluşturulurken hata oluştu'), 'error');
        }
    };

    // Unified Confirm Handler
    const handleConfirmAction = async () => {
        const { type, data } = confirmation;
        if (!type) return;

        // Execute action based on type
        switch (type) {
            case 'DELETE_ATTACHMENT': await confirmDeleteAttachment(data); break;
        }

        setConfirmation({ isOpen: false, type: null, data: null, title: '', message: '' });
    };

    const handleCreateCommunication = async (data: any) => {
        try {
            if (editingCommunication) {
                await auditApi.updateAuditCommunication(id as string, editingCommunication.id, data);
                gecmisiYenile();
                showToast('İletişim başarıyla güncellendi', 'success');
            } else {
                await auditApi.createAuditCommunication(id as string, data);
                gecmisiYenile();
                showToast('İletişim başarıyla oluşturuldu', 'success');
            }
            const comms = await auditApi.getAuditCommunications(id as string);
            setCommunications(Array.isArray(comms) ? comms : []);
            setShowComposeModal(false);
            setEditingCommunication(null);
        } catch (error: any) {
            console.error('Failed to create/update communication:', error);
            showToast(error.message || 'İletişim oluşturulurken hata oluştu', 'error');
        }
    };

    const handleDeleteCommunication = (comm: any) => {
        setPendingActionConfirm({
            title: 'İletişim Taslağını Sil',
            message: 'Bu iletişim kaydını (taslak) silmek istediğinize emin misiniz?',
            onConfirm: async () => {
                try {
                    await auditApi.deleteAuditCommunication(id as string, comm.id);
                    gecmisiYenile();
                    showToast('İletişim başarıyla silindi', 'success');
                    const comms = await auditApi.getAuditCommunications(id as string);
                    setCommunications(Array.isArray(comms) ? comms : []);
                } catch (error) {
                    showToast(getUserErrorMessage(error, 'İletişim silinirken hata oluştu'), 'error');
                }
            }
        });
    };

    const handleCreateMeeting = async (data: any) => {
        try {
            await auditApi.createAuditMeeting(id, data);
            gecmisiYenile();
            showToast('Toplantı tutanağı başarıyla oluşturuldu', 'success');
            const mtgs = await auditApi.getAuditMeetings(id);
            setMeetings(Array.isArray(mtgs) ? mtgs : []);
            setShowMeetingModal(false);
        } catch (error: any) {
            console.error('Failed to create meeting:', error);
            showToast(error.message || 'Toplantı oluşturulurken hata oluştu', 'error');
        }
    };


    if (loading) return <LoadingState />;
    if (!auditData) return (
        <div className="space-y-6">
            <BackButton href={backUrl} label="Denetimlere Dön" />
            <EmptyState icon={AlertCircle} title="Denetim açılamadı" description={okunamadi || 'Denetim bulunamadı ya da silindi.'} />
        </div>
    );

    // Gizlilik: ekipte olmayan denetimin ayrıntısını, beyan vermemiş ekip üyesi çalışma sekmelerini göremez.
    const isTeamMember = gozetimYetkisi || auditData.creatorId === user?.id || ekip.some(u => u.userId === user?.id);
    const restrictConfidentiality = !isTeamMember;
    const restrictIndependence = !!akis?.beyan && akis.beyan.durum !== 'Onaylandı' && !gozetimYetkisi;

    const isSensitiveTabBlocked = restrictConfidentiality || restrictIndependence;
    const blockedReason = restrictConfidentiality 
        ? 'Bu denetimin ekibinde değilsiniz'
        : 'Önce bağımsızlık beyanınızın onaylanması gerekir';

    const SENSITIVE_TABS = new Set(['planning', 'audit_program', 'field_work', 'attachments', 'findings']);
    const CONFIDENTIAL_TABS = new Set(['report', 'history']);
    const isActiveTabForbidden =
        (isSensitiveTabBlocked && SENSITIVE_TABS.has(activeTab)) ||
        (restrictConfidentiality && CONFIDENTIAL_TABS.has(activeTab));
    const effectiveTab = isActiveTabForbidden ? 'overview' : activeTab;

    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <AuditDetailHeader denetim={auditData} backUrl={backUrl} onExport={handleExport} />

            <AuditWorkflowStepper denetim={auditData} sureTalebi={akis?.sureTalebi}>
                <DenetimIslemleri
                    denetim={auditData} surum={akisSurumu} onOkundu={setAkis} onDuzenle={() => setShowEditAuditModal(true)}
                    onDegisti={() => { if (akis?.durum === DENETIM.SILME_ONAYINDA) router.push(backUrl); else loadData(false); }}
                />
            </AuditWorkflowStepper>

            {akis?.beyan && !denetimKapali(auditData.status) && (
                <IndependenceQuickPanel auditId={id} beyan={akis.beyan} onDeclared={() => loadData(false)} />
            )}

            <AuditInformationGrid denetim={auditData} sure={duration} gerceklesenSure={actualDuration} />

            <div className="space-y-5">
                <SegmentedTabs
                    tabs={[
                        { id: 'overview', label: 'Genel Bakış', icon: Activity },
                        { id: 'planning', label: 'Planlama', icon: ClipboardCheck, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'team', label: 'Ekip', icon: Users },
                        { id: 'audit_program', label: 'Program', icon: ClipboardCheck, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'field_work', label: 'Saha', icon: PenTool, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'attachments', label: 'Çalışma Kâğıtları', icon: Paperclip, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'findings', label: 'Bulgular', icon: AlertCircle, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'communications', label: 'İletişim', icon: MessageSquare },
                        { id: 'report', label: 'Sonuç ve Rapor', icon: FileText, disabled: restrictConfidentiality, disabledTooltip: blockedReason },
                        { id: 'history', label: 'Süreç Geçmişi', icon: HistoryIcon, disabled: restrictConfidentiality, disabledTooltip: blockedReason },
                    ]}
                    activeTab={effectiveTab}
                    onChange={(tab) => {
                        if ((isSensitiveTabBlocked && SENSITIVE_TABS.has(tab)) || (restrictConfidentiality && CONFIDENTIAL_TABS.has(tab))) {
                            showToast(blockedReason, 'warning');
                            return;
                        }
                        setActiveTab(tab as typeof SEKMELER[number]);
                    }}
                />

                <div>
                    {effectiveTab === 'overview' && <AuditOverviewTab auditData={auditData} findings={findings} />}

                    {effectiveTab === 'team' && (
                        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditTeamTab auditId={id} uyeler={ekip} duzenlenebilir={!!akis?.ekipDuzenlenebilir} onDegisti={() => loadData(false)} />
                            <div className="border-t border-slate-200 mt-2 pt-6">
                                <AuditTimesheetTab auditId={id as string} />
                            </div>
                        </div>
                    )}

                    {effectiveTab === 'audit_program' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditProgramTab
                                auditId={id}
                                allStaff={allStaff}
                                canEdit={!denetimKapali(auditData.status)}
                            />
                        </div>
                    )}

                    {effectiveTab === 'findings' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditFindingsTab
                            findings={findings}
                            loading={loading}
                            isLocked={denetimKapali(auditData?.status)}
                            onAddFinding={() => { setSelectedFinding(null); setShowFindingModal(true); }}
                            onEditFinding={handleEditFinding}
                            onViewFinding={handleViewFinding}
                        />
                        </div>
                    )}

                    {effectiveTab === 'field_work' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <TestSteps
                                auditId={id as string}
                                unitId={auditData.unitId || auditData.auditableUnitId || ''}
                                onProgressUpdate={() => loadData(false)}
                            />
                        </div>
                    )}

                    {effectiveTab === 'attachments' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <WorkpaperList
                                auditId={id as string}
                                currentUser={user}
                            />
                            {attachments.length > 0 && (
                                <AuditAttachmentsTab
                                    attachments={attachments}
                                    kilitli={denetimKapali(auditData.status)}
                                    onAddAttachment={() => setShowAttachmentModal(true)}
                                    onDeleteAttachment={handleDeleteAttachment}
                                    onDownloadAttachment={handleDownloadWorkpaper}
                                />
                            )}
                        </div>
                    )}

                    {effectiveTab === 'report' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                             {auditData.type === 'Soruşturma' || auditData.type === 'İnceleme' ? (
                                 <InvestigationReportSection
                                     duzenlenebilir={!!akis?.icerikDuzenlenebilir}
                                     auditId={id}
                                     auditData={auditData}
                                     allStaff={allStaff}
                                 />
                             ) : RAPOR_ASAMALARI.includes(auditData.status) ? (
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <AuditOpinionSection
                                            selectedOpinion={selectedOpinion}
                                            opinionOptions={opinionOptions}
                                            setSelectedOpinion={setSelectedOpinion}
                                            onSaveOpinion={handleSaveOpinion}
                                            currentSavedOpinion={auditData.opinion || ''}
                                            findings={findings}
                                            readOnly={!akis?.icerikDuzenlenebilir}
                                        />

                                        <AuditReportSection
                                            imzaliRaporlar={reportAttachments.filter(a => a._category === 'Nihai Rapor')}
                                            onDownload={handleDownloadWorkpaper}
                                            onGeneratePDF={handleGeneratePDF}
                                            onGenerateWord={handleGenerateWord}
                                            onShowUploadFinalModal={() => setShowUploadFinalModal(true)}
                                        />
                                    </div>
                                ) : (
                                    <EmptyState icon={FileText} title="Sonuç ve Rapor" description="Denetim görüşü ve rapor, denetim gözden geçirmeye gönderilince burada açılır." />
                                )}
                            {!isSensitiveTabBlocked && (
                                <AuditAttachmentsTab
                                    attachments={reportAttachments}
                                    onAddAttachment={() => setShowReportAttachmentModal(true)}
                                    onDeleteAttachment={handleDeleteAttachment}
                                    onDownloadAttachment={handleDownloadWorkpaper}
                                    kilitli={denetimKapali(auditData.status)}
                                    title="Rapor Ekleri"
                                    isReportTab
                                    emptyTitle="Rapor Eki Yok"
                                    emptyDescription="Açılış ve kapanış tutanakları, bulgu kanıtları ve imzalı rapor burada saklanır."
                                />
                            )}
                        </div>
                    )}

                    {effectiveTab === 'planning' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditPlanningTab
                                auditData={auditData}
                                staffList={allStaff}
                                onOpenOfficialLetter={(letterType) => {
                                    setEditingCommunication(null);
                                    setComposeDefaultType(letterType);
                                    setShowComposeModal(true);
                                }}
                            />
                        </div>
                    )}

                    {effectiveTab === 'communications' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <CommunicationTimeline 
                                communications={communications} 
                                meetings={meetings} 
                                auditDetails={auditData}
                                staffList={allStaff}
                                onNewCommunication={(defaultType) => {
                                    setEditingCommunication(null);
                                    setComposeDefaultType(defaultType || 'ASSIGNMENT_LETTER');
                                    setShowComposeModal(true);
                                }}
                                onNewMeeting={() => { setEditingMeeting(null); setShowMeetingModal(true); }}
                                onEditCommunication={(comm) => { setEditingCommunication(comm); setShowComposeModal(true); }}
                                onDeleteCommunication={handleDeleteCommunication}
                                onEditMeeting={(meeting) => { setEditingMeeting(meeting); setShowMeetingModal(true); }}
                                onDeleteMeeting={handleDeleteMeeting}
                            />
                        </div>
                    )}

                    {effectiveTab === 'history' && (
                        <AuditHistoryTab auditLogs={auditLogs} />
                    )}
                </div>
            </div>


            {/* MODALS */}

            {/* Finding Modal */}
            {showFindingModal && (
                <CreateFindingModal
                    isOpen={showFindingModal}
                    onClose={() => { setShowFindingModal(false); setSelectedFinding(null); }}
                    onSuccess={() => { loadData(); gecmisiYenile(); }}
                    preSelectedAuditId={id}
                    editFindingId={selectedFinding?.id}
                    initialFinding={selectedFinding}
                />
            )}

            {/* View Finding Modal */}
            {showViewFindingModal && selectedFinding && (
                <FindingDetailModal
                    isOpen={showViewFindingModal}
                    onClose={() => setShowViewFindingModal(false)}
                    finding={selectedFinding}
                    onDegisti={() => { loadData(); gecmisiYenile(); }}
                    onEdit={(f) => { setShowViewFindingModal(false); handleEditFinding(f); }}
                />
            )}

            {/* Standard Confirmation Modal */}
            {confirmation.isOpen && (
                <ConfirmModal
                    isOpen={confirmation.isOpen}
                    title={confirmation.title}
                    message={confirmation.message}
                    onConfirm={handleConfirmAction}
                    onClose={() => setConfirmation({ isOpen: false, type: null, data: null, title: '', message: '' })}
                    confirmText="Sil"
                    type="danger"
                />
            )}

            {/* Attachment Modal */}
            <Modal
                isOpen={showAttachmentModal}
                onClose={() => setShowAttachmentModal(false)}
                title="Yeni Ek"
                size="md"
                footer={<ModalFooter onCancel={() => setShowAttachmentModal(false)} onSubmit={() => handleAddAttachment()} submitText="Yükle" disabled={!newAttachment.file} />}
            >
                <div className="space-y-6">
                    <div className="flex flex-col gap-2">
                        <FormInput label="Dosya Adı / Başlık"
                            type="text"
                            placeholder="Örn: Açılış Tutanağı"
                            value={newAttachment.name}
                            onChange={e => setNewAttachment(prev => ({ ...prev, name: e.target.value }))}
                            required
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <FormTextarea label="Açıklama" className="resize-none"
                            rows={3}
                            placeholder="Dosya içeriği hakkında kısa bilgi..."
                            value={newAttachment.description}
                            onChange={e => setNewAttachment(prev => ({ ...prev, description: e.target.value }))}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Dosya Seçimi</label>
                        <FileUpload 
                            multiple={false}
                            onFileSelect={(files) => setNewAttachment(prev => ({ ...prev, file: files?.[0] || null }))}
                            description="Dosyayı buraya sürükleyin"
                        />
                    </div>
                </div>
            </Modal>

            {/* Report Attachment Upload Modal */}
            <Modal
                isOpen={showReportAttachmentModal}
                onClose={() => setShowReportAttachmentModal(false)}
                title="Yeni Rapor Eki"
                size="md"
                footer={<ModalFooter onCancel={() => setShowReportAttachmentModal(false)} onSubmit={() => handleAddReportAttachment()} submitText="Yükle" disabled={!newReportAttachment.file} />}
            >
                <div className="space-y-6">
                    <div className="flex flex-col gap-2">
                        <CustomSelect label="Ek Kategorisi"
                            value={newReportAttachment.category}
                            onChange={(val) => setNewReportAttachment(prev => ({ ...prev, category: val as string }))}
                            options={[
                                { value: 'Açılış Tutanağı', label: 'Açılış Tutanağı' },
                                { value: 'Kapanış Tutanağı', label: 'Kapanış Tutanağı' },
                                { value: 'Bulgu Kanıtı', label: 'Bulgu Kanıtı' },
                                { value: 'Nihai Rapor', label: 'Nihai Rapor' },
                                { value: 'Rapor Eki', label: 'Diğer Rapor Eki' },
                            ]}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <FormTextarea label="Açıklama" className="resize-none"
                            rows={2}
                            placeholder="Ek hakkında kısa bilgi (opsiyonel)..."
                            value={newReportAttachment.description}
                            onChange={e => setNewReportAttachment(prev => ({ ...prev, description: e.target.value }))}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Dosya Seçimi</label>
                        <FileUpload 
                            multiple={false}
                            onFileSelect={(files) => setNewReportAttachment(prev => ({ ...prev, file: files?.[0] || null }))}
                            description="Rapor ekini buraya sürükleyin"
                        />
                    </div>
                </div>
            </Modal>

            {/* Upload Signed Final Report Modal */}
            <Modal
                isOpen={showUploadFinalModal}
                onClose={() => setShowUploadFinalModal(false)}
                title="İmzalı Rapor Yükle"
                size="md"
                footer={<ModalFooter onCancel={() => setShowUploadFinalModal(false)} onSubmit={() => handleUploadFinalReport()} submitText="Yükle" disabled={!finalReportFile} />}
            >
                <div className="flex flex-col items-center gap-6 text-center">
                    <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center text-primary mb-2 shadow-inner">
                        <Upload size={36} />
                    </div>
                    <div className="w-full">
                        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                            Islak imzalı veya e-imzalı nihai denetim raporunu sisteme yükleyiniz. 
                            Bu dosya <span className="font-bold text-slate-900">"Nihai Rapor"</span> olarak işaretlenecektir.
                        </p>
                        <FileUpload 
                            multiple={false}
                            accept=".pdf"
                            onFileSelect={(files) => setFinalReportFile(files?.[0] || null)}
                            description="İmzalı PDF raporunu buraya bırakın"
                        />
                    </div>
                </div>
            </Modal>

            {/* Edit Audit Modal */}
            {showEditAuditModal && (
                <CreateAuditModal
                    isOpen={showEditAuditModal}
                    onClose={() => setShowEditAuditModal(false)}
                    denetim={auditData}
                    izin={akis ?? undefined}
                    onSuccess={() => loadData(false)}
                />
            )}

            {/* Communication Modals */}
            {showComposeModal && (
                <ComposeLetterModal
                    isOpen={showComposeModal}
                    onClose={() => { setShowComposeModal(false); setEditingCommunication(null); }}
                    onSubmit={handleCreateCommunication}
                    auditDetails={auditData}
                    staffList={allStaff}
                    initialData={editingCommunication}
                    defaultType={composeDefaultType}
                />
            )}
            
            {showMeetingModal && (
                <MeetingMinutesModal
                    isOpen={showMeetingModal}
                    onClose={() => setShowMeetingModal(false)}
                    auditDetails={auditData}
                    onSubmit={handleCreateMeeting}
                />
            )}

            <ConfirmModal
                isOpen={!!pendingActionConfirm}
                onClose={() => setPendingActionConfirm(null)}
                onConfirm={async () => {
                    if (pendingActionConfirm) {
                        await pendingActionConfirm.onConfirm();
                        setPendingActionConfirm(null);
                    }
                }}
                title={pendingActionConfirm?.title || 'Onay Gerekli'}
                message={pendingActionConfirm?.message || ''}
                confirmText="Sil"
                variant="danger"
            />
        </div>
    );
}


export default function AuditDetailPage(props: any) {
    return (
        <AuditDetailPageContent {...props} />
    );
}
