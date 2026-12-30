'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText, AlertCircle, MessageSquare, ClipboardCheck, Users, History as HistoryIcon, Paperclip, Activity } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getAuditCode } from '@/lib/audit-utils';
import { ekipApi, type EkipKisisi } from '@/lib/ekip-api';
import { auditApi, Finding, type DenetimAkisi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import CreateFindingModal from '@/components/audit/CreateFindingModal';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import EmptyState from '@/components/ui/EmptyState';
import DenetimIslemleri from '@/components/audit/DenetimIslemleri';
import FindingDetailModal from '@/components/modals/FindingDetailModal';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import DenetimBeyani from '@/components/audit/beyan/DenetimBeyani';
import { BEYAN } from '@/lib/beyan-api';
import { belgeIndir } from '@/lib/belgeler';

import AuditDetailHeader from '@/components/audit/detail/AuditDetailHeader';
import AuditWorkflowStepper from '@/components/audit/detail/AuditWorkflowStepper';
import AuditInformationGrid from '@/components/audit/detail/AuditInformationGrid';
import AuditOpinionSection from '@/components/audit/detail/AuditOpinionSection';
import AuditReportSection from '@/components/audit/detail/AuditReportSection';
import InvestigationReportSection from '@/components/audit/detail/InvestigationReportSection';
import AuditOverviewTab from '@/components/audit/detail/AuditOverviewTab';
import AuditFindingsTab from '@/components/audit/detail/AuditFindingsTab';
import KlasorBaglantilari from '@/components/audit/kagit/KlasorBaglantilari';
import KagitListesi from '@/components/audit/kagit/KagitListesi';
import AuditTeamTab, { type EkipUyesi } from '@/components/audit/detail/AuditTeamTab';
import type { IslemKaydi } from '@/lib/logs-api';
import AuditHistoryTab from '@/components/audit/detail/AuditHistoryTab';
import DenetimEforu from '@/components/audit/detail/DenetimEforu';
import AuditIletisimTab from '@/components/audit/detail/AuditIletisimTab';
import AuditPlanningTab from '@/components/audit/detail/AuditPlanningTab';
import AuditProgramTab from '@/components/audit/detail/AuditProgramTab';
import { surecRiski } from '@/lib/evren';
import { getUserErrorMessage } from '@/lib/error-utils';
import useUrlTab from '@/hooks/useUrlTab';
import { takvimApi } from '@/lib/takvim-api';
import { DENETIM, denetimKapali } from '@/lib/denetim-durumu';
import { ozelligi, useSecenekler } from '@/lib/listeler-api';

const opinionOptions = [
    { value: "Olumlu - Etkin", label: "Olumlu (Etkin)", subtitle: "Kontroller işliyor, riskler yeterince karşılanıyor", className: "text-emerald-700 bg-emerald-50" },
    { value: "Olumlu - Güçlü", label: "Olumlu (Güçlü)", subtitle: "Kontroller iyi işliyor, birkaç küçük eksik var", className: "text-emerald-700 bg-emerald-50" },
    { value: "Gelişime Açık - Orta", label: "Gelişime Açık (Orta)", subtitle: "Orta önemde eksikler var, giderilmesi izlenecek", className: "text-amber-700 bg-amber-50" },
    { value: "Gelişime Açık - Önemli", label: "Gelişime Açık (Önemli)", subtitle: "Önemli eksikler var, yönetimin önlem alması gerekiyor", className: "text-amber-700 bg-amber-50" },
    { value: "Yetersiz - Zayıf", label: "Yetersiz (Zayıf)", subtitle: "Kontroller zayıf, ciddi riskler var", className: "text-red-700 bg-red-50" },
    { value: "Yetersiz - Kritik", label: "Yetersiz (Kritik)", subtitle: "Kritik eksikler var, hemen önlem alınması gerekiyor", className: "text-red-700 bg-red-50" },
    { value: "Görüş Bildirilemedi", label: "Görüş Bildirilemedi", subtitle: "Denetimin kapsamı kısıtlandı ya da yeterli kanıt toplanamadı", className: "text-slate-700 bg-slate-50" }
];

const RAPOR_ASAMALARI: string[] = [DENETIM.INCELEMEDE, DENETIM.MUDURDE, DENETIM.TAMAMLANDI];

const SEKMELER = [
    'overview', 'planning', 'team', 'audit_program', 'attachments', 'findings', 'communications', 'report', 'history',
] as const;

function AuditDetailPageContent({ params }: { params: { id: string } }) {
    const router = useRouter();
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const turler = useSecenekler('DENETIM_TURU');
    const id = params.id as string;

    const gozetimYetkisi = yetkili('AUDIT:FINDING_SUPERVISE');

    const [duration, setDuration] = useState(0);
    const [actualDuration, setActualDuration] = useState(0);
    const [activeTab, setActiveTab] = useUrlTab(SEKMELER, 'overview');
    const [loading, setLoading] = useState(true);

    const [showFindingModal, setShowFindingModal] = useState(false);
    const [showViewFindingModal, setShowViewFindingModal] = useState(false);
    const [selectedFinding, setSelectedFinding] = useState<any>(null);
    const [auditData, setAuditData] = useState<any>(null);
    useKayitBasligi(auditData?.code, auditData?.title);
    const [findings, setFindings] = useState<Finding[]>([]);
    const [ekip, setEkip] = useState<EkipUyesi[]>([]);
    const [okunamadi, setOkunamadi] = useState('');
    const [akis, setAkis] = useState<DenetimAkisi | null>(null);
    /** Ekip ya da beyan değişince akış engelleri yeniden okunur */
    const [akisSurumu, setAkisSurumu] = useState(0);
    /** Test adımından bulgu yazılınca program yeniden okunur */
    const [programSurumu, setProgramSurumu] = useState(0);
    const [auditLogs, setAuditLogs] = useState<IslemKaydi[]>([]);

    /** Planlama sekmesinden istenen yazı türü */
    const [acilacakYazi, setAcilacakYazi] = useState<string | null>(null);
    const yaziAcildi = useCallback(() => setAcilacakYazi(null), []);

    const [allStaff, setAllStaff] = useState<EkipKisisi[]>([]);

    /** İmzalı rapor yüklenince rapor ekleri yeniden okunur */
    const [ekSurumu, setEkSurumu] = useState(0);
    const [showEditAuditModal, setShowEditAuditModal] = useState(false);
    useEffect(() => {
        loadData();
    }, [id, user?.id]);

    const loadData = async (tamEkran = true) => {
        if (tamEkran) setLoading(true);
        try {
            const audit = await auditApi.getAuditById(id);

            try {
                setAllStaff(await ekipApi.kisiler('audit'));
            } catch (e) { showToast(getUserErrorMessage(e, 'Personel listesi okunamadı.'), 'error'); }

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

                if (audit.plannedStartDate && audit.plannedEndDate) takvimApi.isGunu(audit.plannedStartDate, audit.plannedEndDate).then(setDuration).catch(() => setDuration(0));
                if (audit.actualStartDate) {
                    const end = audit.actualEndDate || new Date().toISOString();
                    takvimApi.isGunu(audit.actualStartDate, end).then(setActualDuration).catch(() => setActualDuration(0));
                }

                setFindings(audit.findings || []);

            } else {
                setAuditData(null);
            }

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

    const handleEditFinding = (finding: any) => {
        setSelectedFinding(finding);
        setShowFindingModal(true);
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

    const belgeyiIndir = async () => {
        try {
            await belgeIndir.denetim(id);
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Belge indirilemedi.'), 'error');
        }
    };

    if (loading) return <LoadingState />;
    if (!auditData) return (
        <div className="space-y-6">
            <EmptyState icon={AlertCircle} title="Denetim açılamadı" description={okunamadi || 'Denetim bulunamadı ya da silindi.'} />
        </div>
    );

    // Gizlilik: ekipte olmayan denetimin ayrıntısını, beyan vermemiş ekip üyesi çalışma sekmelerini göremez.
    const isTeamMember = gozetimYetkisi || auditData.creatorId === user?.id || ekip.some(u => u.userId === user?.id);
    const restrictConfidentiality = !isTeamMember;
    const restrictIndependence = !!akis?.beyan && akis.beyan.durum !== BEYAN.GECERLI && !gozetimYetkisi;

    const isSensitiveTabBlocked = restrictConfidentiality || restrictIndependence;
    const blockedReason = restrictConfidentiality 
        ? 'Bu denetimin ekibinde değilsiniz'
        : akis?.beyan?.durum ? 'Bağımsızlık beyanınız inceleniyor' : 'Önce bağımsızlık beyanınızı verin';

    const gorevliler = ekip.map(u => ({ value: u.userId, label: u.user.displayName || 'Kullanıcı', subtitle: u.user.title ?? undefined }));

    const SENSITIVE_TABS = new Set(['planning', 'audit_program', 'attachments', 'findings']);
    const CONFIDENTIAL_TABS = new Set(['report', 'history']);
    const isActiveTabForbidden =
        (isSensitiveTabBlocked && SENSITIVE_TABS.has(activeTab)) ||
        (restrictConfidentiality && CONFIDENTIAL_TABS.has(activeTab));
    const effectiveTab = isActiveTabForbidden ? 'overview' : activeTab;

    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <AuditDetailHeader denetim={auditData} onExport={belgeyiIndir} />

            <AuditWorkflowStepper denetim={auditData} sureTalebi={akis?.sureTalebi}>
                <DenetimIslemleri
                    denetim={auditData} surum={akisSurumu} onOkundu={setAkis} onDuzenle={() => setShowEditAuditModal(true)}
                    onDegisti={() => { if (akis?.durum === DENETIM.SILME_ONAYINDA) router.push('/audit/audits'); else loadData(false); }}
                />
            </AuditWorkflowStepper>

            {akis?.beyan && !denetimKapali(auditData.status) && (
                <DenetimBeyani denetim={{ id, ad: [auditData.auditCode, auditData.title].filter(Boolean).join(' ') }} beyan={akis.beyan} onVerildi={() => loadData(false)} />
            )}

            <AuditInformationGrid denetim={auditData} sure={duration} gerceklesenSure={actualDuration} />

            <div className="space-y-5">
                <SegmentedTabs
                    tabs={[
                        { id: 'overview', label: 'Genel Bakış', icon: Activity },
                        { id: 'planning', label: 'Planlama', icon: ClipboardCheck, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
                        { id: 'team', label: 'Ekip', icon: Users },
                        { id: 'audit_program', label: 'Çalışma Programı', icon: ClipboardCheck, disabled: isSensitiveTabBlocked, disabledTooltip: blockedReason },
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
                            <AuditTeamTab auditId={id} denetim={auditData} uyeler={ekip} duzenlenebilir={!!akis?.ekipDuzenlenebilir} onDegisti={() => loadData(false)} />
                            <DenetimEforu denetim={{ id: auditData.id, auditCode: auditData.auditCode, title: auditData.title }} />
                        </div>
                    )}

                    {effectiveTab === 'audit_program' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditProgramTab
                                auditId={id} unitId={auditData.auditableUnitId || null} gorevliler={gorevliler} surum={programSurumu}
                                onDegisti={() => loadData(false)}
                                onBulguAc={denetimKapali(auditData.status) ? undefined : adim => {
                                    setSelectedFinding({ auditTestId: adim.id, description: adim.conclusion, risk: adim.control ? surecRiski(adim.control.risk) : undefined });
                                    setShowFindingModal(true);
                                }}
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

                    {effectiveTab === 'attachments' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <KagitListesi denetimId={id} onDegisti={gecmisiYenile} />
                            <KlasorBaglantilari denetimId={id} onDegisti={gecmisiYenile} />
                        </div>
                    )}

                    {effectiveTab === 'report' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                             {ozelligi(turler, auditData.type) === 'SORUSTURMA' ? (
                                 <InvestigationReportSection
                                     duzenlenebilir={!!akis?.icerikDuzenlenebilir}
                                     auditId={id}
                                     auditData={auditData}
                                     onBulguEkle={() => { setSelectedFinding(null); setShowFindingModal(true); setActiveTab('findings'); }}
                                     onKaydedildi={() => loadData(false)}
                                 />
                             ) : RAPOR_ASAMALARI.includes(auditData.status) ? (
                                    <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 items-start">
                                        <AuditOpinionSection denetim={auditData} bulgular={findings} secenekler={opinionOptions} kilitli={!akis?.icerikDuzenlenebilir} onKaydedildi={() => { gecmisiYenile(); loadData(false); }} />
                                        <AuditReportSection
                                            denetim={auditData} surum={ekSurumu} onDegisti={() => { setEkSurumu(s => s + 1); gecmisiYenile(); }}
                                        />
                                    </div>
                                ) : (
                                    <EmptyState icon={FileText} title="Sonuç ve Rapor" description="Denetim görüşü ve rapor, denetim gözden geçirmeye gönderilince burada açılır." />
                                )}
                            {!isSensitiveTabBlocked && (
                                <KagitListesi ek denetimId={id} surum={ekSurumu} onDegisti={() => { setEkSurumu(s => s + 1); gecmisiYenile(); }} />
                            )}
                        </div>
                    )}

                    {effectiveTab === 'planning' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditPlanningTab
                                auditData={auditData}
                                onYaziHazirla={auditData.status === 'İptal' ? undefined : tur => { setAcilacakYazi(tur); setActiveTab('communications'); }}
                            />
                        </div>
                    )}

                    {effectiveTab === 'communications' && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AuditIletisimTab audit={auditData} acilacakYazi={acilacakYazi} onAcildi={yaziAcildi} onDegisti={gecmisiYenile} />
                        </div>
                    )}

                    {effectiveTab === 'history' && (
                        <AuditHistoryTab auditLogs={auditLogs} />
                    )}
                </div>
            </div>

            {showFindingModal && (
                <CreateFindingModal
                    isOpen={showFindingModal}
                    onClose={() => { setShowFindingModal(false); setSelectedFinding(null); }}
                    onSuccess={() => { loadData(false); gecmisiYenile(); setProgramSurumu(s => s + 1); }}
                    preSelectedAuditId={id}
                    editFindingId={selectedFinding?.id}
                    initialFinding={selectedFinding}
                />
            )}

            {showViewFindingModal && selectedFinding && (
                <FindingDetailModal
                    isOpen={showViewFindingModal}
                    onClose={() => setShowViewFindingModal(false)}
                    finding={selectedFinding}
                    onDegisti={() => { loadData(); gecmisiYenile(); }}
                    onEdit={(f) => { setShowViewFindingModal(false); handleEditFinding(f); }}
                />
            )}

            {showEditAuditModal && (
                <CreateAuditModal
                    isOpen={showEditAuditModal}
                    onClose={() => setShowEditAuditModal(false)}
                    denetim={auditData}
                    izin={akis ?? undefined}
                    onSuccess={() => loadData(false)}
                />
            )}

        </div>
    );
}

export default function AuditDetailPage(props: any) {
    return (
        <AuditDetailPageContent {...props} />
    );
}
