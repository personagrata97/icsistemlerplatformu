'use client';
import { formatDate } from '@/lib/format-utils';

import React, { useEffect, useState } from 'react';
import {
    Building2,
    ShieldCheck,
    Clock,
    Layers,
    History,
    Wrench,
    Save,
    Download,
    Upload,
    RotateCcw,
    RefreshCw,
    CheckCircle2,
    AlertTriangle,
} from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import CustomSelect from '@/components/ui/CustomSelect';
import Switch from '@/components/ui/Switch';
import Alert from '@/components/ui/Alert';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Modal from '@/components/ui/Modal';
import DataTable from '@/components/ui/DataTable';
import SectionCard from '@/components/ui/SectionCard';
import { FileUpload } from '@/components/ui/FileUpload';
import { setFrontendGovernanceConfig } from '@/lib/governance-runtime';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import useUrlTab from '@/hooks/useUrlTab';

const BOLUMLER = ['identity', 'workflow', 'findingPolicy', 'sampling', 'versions', 'diagnostics'] as const;
type SubSection = typeof BOLUMLER[number];

function KurumParametreleri() {
    const { showToast } = useToast();
    const router = useRouter();
    const { yetkili } = useAuth();
    const yayimlar = yetkili('AUDIT:GOVERNANCE_PUBLISH');
    const kurallariDuzenler = yayimlar || yetkili('AUDIT:GOVERNANCE_EDIT');
    // Sistem yöneticisi yalnızca kurum bilgilerini değiştirir; denetim kuralları teftiş yönetimine aittir.
    const yalnizKimlik = !kurallariDuzenler;
    const taslakKaydeder = !yayimlar && kurallariDuzenler;
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [subTab, setSubTab] = useUrlTab(BOLUMLER, 'identity');

    const [activeVersion, setActiveVersion] = useState<any>(null);
    const [config, setConfig] = useState<any>(null);
    const [versions, setVersions] = useState<any[]>([]);

    const [versionTitle, setVersionTitle] = useState('');
    const [changeSummary, setChangeSummary] = useState('');

    // Diagnostics / Self-Heal states
    const [diagnostics, setDiagnostics] = useState<any>(null);
    const [runningDiagnostics, setRunningDiagnostics] = useState(false);
    const [runningSelfHeal, setRunningSelfHeal] = useState(false);

    // Logo & Bundle Upload refs
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [rollbackTarget, setRollbackTarget] = useState<{ versionId: string; versionNo: number } | null>(null);
    const [uploadModalType, setUploadModalType] = useState<'bundle' | 'logo' | null>(null);
    const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

    const loadGovernanceData = async () => {
        try {
            setLoading(true);
            const [cfgRes, versRes] = await Promise.all([
                auditApi.getGovernanceConfig(),
                auditApi.getGovernanceVersions().catch(() => []),
            ]);
            const resolvedCfg = cfgRes?.config || cfgRes;
            setActiveVersion(cfgRes?.meta);
            setConfig(resolvedCfg);
            setFrontendGovernanceConfig(resolvedCfg);
            setVersions(Array.isArray(versRes) ? versRes : []);
        } catch (err: any) {
            showToast(err?.message || 'Kurum parametreleri yüklenemedi', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadGovernanceData();
    }, []);

    const handlePublishConfig = async () => {
        if (!config) return;
        try {
            setSaving(true);
            await auditApi.saveGovernanceConfig({
                config: yalnizKimlik ? { identity: config.identity } : config,
                title: versionTitle.trim() || `Parametre Güncellemesi (${formatDate(new Date())})`,
                changeSummary: changeSummary.trim() || 'Yönetici paneli üzerinden parametre güncellemesi yapıldı.',
                publish: !taslakKaydeder,
            });
            showToast(taslakKaydeder ? 'Taslak kaydedildi. Yürürlüğe girmesi için yayımlanması gerekir.' : 'Yeni sürüm kaydedildi ve yürürlüğe girdi.', 'success');
            setVersionTitle('');
            setChangeSummary('');
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Kurum parametreleri kaydedilemedi', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleRollbackVersion = (versionId: string, versionNo: number) => {
        setRollbackTarget({ versionId, versionNo });
    };

    const confirmRollbackVersion = async () => {
        if (!rollbackTarget) return;
        try {
            setSaving(true);
            await auditApi.rollbackGovernanceVersion(rollbackTarget.versionId);
            showToast(`v${rollbackTarget.versionNo} yapılandırmasına geri dönüldü ve aktif edildi.`, 'success');
            setRollbackTarget(null);
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Geri alma işlemi başarısız oldu', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handlePublishDraft = async (versionId: string, versionNo: number) => {
        try {
            setSaving(true);
            await auditApi.publishGovernanceDraft(versionId);
            showToast(`Sürüm ${versionNo} yürürlüğe girdi.`, 'success');
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Taslak yayımlanamadı', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleExportBundle = async () => {
        try {
            const bundle = await auditApi.exportGovernanceBundle();
            const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Sistem Parametre Paketi v${activeVersion?.versionNumber || 1}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showToast('Çevrimdışı transfer paketi indirildi.', 'success');
        } catch (err: any) {
            showToast(err?.message || 'Dosya indirilemedi', 'error');
        }
    };

    const handleImportBundleFile = async (file: File) => {
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            setSaving(true);
            await auditApi.importGovernanceBundle(parsed);
            showToast('Dosya doğrulandı ve yeni sürüm olarak yüklendi.', 'success');
            setUploadModalType(null);
            setPendingUploadFile(null);
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Dosya yüklenemedi. Sistemden indirilmiş, değiştirilmemiş bir parametre dosyası seçin.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleUploadLogoFile = async (file: File) => {
        if (!file) return;
        try {
            setUploadingLogo(true);
            const res = await auditApi.uploadGovernanceLogo(file);
            const nextPath = res?.logoFilePath || res?.path;
            if (nextPath && config) {
                const updatedCfg = {
                    ...config,
                    identity: { ...config.identity, logoFilePath: nextPath },
                };
                setConfig(updatedCfg);
                setFrontendGovernanceConfig(updatedCfg);
            }
            setUploadModalType(null);
            setPendingUploadFile(null);
            showToast('Kurum logosu sunucuya yüklendi. Değişikliği kalıcı kılmak için "Kaydet ve Yayınla"ya tıklayınız.', 'success');
        } catch (err: any) {
            showToast(err?.message || 'Logo yüklenemedi', 'error');
        } finally {
            setUploadingLogo(false);
        }
    };

    const handleRunDiagnostics = async () => {
        try {
            setRunningDiagnostics(true);
            const res = await auditApi.runGovernanceDiagnostics();
            setDiagnostics(res);
            showToast('Sistem bütünlük taraması tamamlandı.', 'info');
        } catch (err: any) {
            showToast(err?.message || 'Sistem taraması başlatılamadı', 'error');
        } finally {
            setRunningDiagnostics(false);
        }
    };

    const handleRunSelfHeal = async () => {
        try {
            setRunningSelfHeal(true);
            const res = await auditApi.runGovernanceSelfHeal();
            setDiagnostics(res);
            showToast('Otomatik tutarlılık onarımı tamamlandı.', 'success');
        } catch (err: any) {
            showToast(err?.message || 'Onarım işlemi başarısız oldu', 'error');
        } finally {
            setRunningSelfHeal(false);
        }
    };

    if (loading || !config) {
        return <LoadingState message="Kurum parametreleri yükleniyor..." />;
    }

    const identity = config.identity || {};
    const workflow = config.workflow || {};
    const findingPolicy = config.findingPolicy || {};
    const samplingAndRisk = config.samplingAndRisk || {};
    const reportTypes = Array.isArray(config.reportTypes) ? config.reportTypes : [];
    const solutionCategories: string[] = Array.isArray(findingPolicy.solutionCategories) ? findingPolicy.solutionCategories : [];

    const navItems: { id: SubSection; label: string; icon: any }[] = [
        { id: 'identity', label: 'Kurum ve Rapor Düzeni', icon: Building2 },
        ...(yalnizKimlik ? [] : [{ id: 'workflow', label: 'İş Akışı ve Onay Kuralları', icon: ShieldCheck },
        { id: 'findingPolicy', label: 'Bulgu Süreleri', icon: Clock },
        { id: 'sampling', label: 'Denetim Sıklığı ve Kalite', icon: Layers }] as const),
        { id: 'versions', label: `Sürüm Geçmişi (${versions.length})`, icon: History },
        ...(yayimlar || yetkili('ADMIN:PARAM_EDIT') ? [{ id: 'diagnostics' as const, label: 'Kayıt Kontrolü', icon: Wrench }] : []),
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Kurum Parametreleri" subtitle="Kurum bilgileri, onay kuralları, bulgu süreleri ve rapor düzeni" />
            {/* Top Status & Publish Bar */}
            <SectionCard
                title={`Yürürlükteki Sürüm: ${activeVersion?.versionNumber || 1}`}
                subtitle="Yaptığınız değişiklikler Kaydet ve Yayınla dediğinizde yeni sürüm olarak yürürlüğe girer. Eski sürümlere Sürüm Geçmişi sekmesinden dönebilirsiniz."
                icon={<Building2 size={16} />}
                compact
                actions={
                    <>
                        <Button
                            yetki="DOCUMENT:MANAGE"
                            size="sm"
                            variant="secondary"
                            leftIcon={<Layers size={15} />}
                            onClick={() => router.push('/audit/regulations')}
                        >
                            Mevzuat Dokümanı Yükle
                        </Button>
                        <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Download size={15} />}
                            onClick={handleExportBundle}
                        >
                            Dosyaya Aktar
                        </Button>
                        <Button
                            yetki="AUDIT:GOVERNANCE_PUBLISH"
                            size="sm"
                            variant="secondary"
                            leftIcon={<Upload size={14} />}
                            onClick={() => {
                                setPendingUploadFile(null);
                                setUploadModalType('bundle');
                            }}
                        >
                            Dosyadan Yükle
                        </Button>
                        <Button
                            size="sm"
                            variant="primary"
                            leftIcon={<Save size={15} />}
                            disabled={saving}
                            onClick={handlePublishConfig}
                        >
                            {saving ? 'Kaydediliyor...' : taslakKaydeder ? 'Taslak Olarak Kaydet' : 'Kaydet ve Yayınla'}
                        </Button>
                    </>
                }
            >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormInput
                        label="Sürüm Başlığı (isteğe bağlı)"
                        value={versionTitle}
                        onChange={(e) => setVersionTitle(e.target.value)}
                        placeholder="Örn: 2026 Prosedür Revizyonu"
                    />
                    <FormInput
                        label="Değişiklik Gerekçesi"
                        value={changeSummary}
                        onChange={(e) => setChangeSummary(e.target.value)}
                        placeholder="Örn: Kritik bulgu süresi güncellendi"
                    />
                </div>
            </SectionCard>

            {/* Section Tabs (Merkezi SegmentedTabs) */}
            <SegmentedTabs
                tabs={navItems}
                activeTab={subTab}
                onChange={(id) => setSubTab(id as SubSection)}
            />

            {/* 1. Identity & Reporting Standards */}
            {subTab === 'identity' && (
                <div className="space-y-6">
                    <SectionCard
                        title="Kurum Bilgileri ve Rapor Düzeni"
                        icon={<Building2 size={16} />}
                        compact
                        bodyClassName="space-y-5"
                    >
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <FormInput
                                label="Kurum Kısa Adı"
                                value={identity.companyName || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, companyName: e.target.value } })}
                            />
                            <FormInput
                                label="Kurum Tam Unvanı"
                                value={identity.companyFullName || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, companyFullName: e.target.value } })}
                            />
                            <FormInput
                                label="Birim Adı"
                                value={identity.departmentName || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, departmentName: e.target.value } })}
                            />
                            <FormInput
                                label="Platform Başlığı"
                                value={identity.platformName || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, platformName: e.target.value } })}
                            />
                            <FormInput
                                label="Birim Yöneticisi Unvanı"
                                value={identity.headTitle || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, headTitle: e.target.value } })}
                            />
                            <FormInput
                                label="Gizlilik İbaresi"
                                value={identity.confidentiality || ''}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, confidentiality: e.target.value } })}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-slate-100 items-end">
                            <CustomSelect
                                label="Yazı Tipi (PDF ve Word)"
                                value={identity.fontFamily || 'Arial'}
                                onChange={(val) => setConfig({ ...config, identity: { ...identity, fontFamily: val as string } })}
                                options={[
                                    { value: 'Arial', label: 'Arial' },
                                    { value: 'Calibri', label: 'Calibri' },
                                    { value: 'Times New Roman', label: 'Times New Roman' },
                                ]}
                            />
                            <FormInput
                                label="Metin Boyutu (punto)"
                                type="number"
                                min={8}
                                max={14}
                                value={identity.bodyFontSizePt ?? 10}
                                onChange={(e) => setConfig({ ...config, identity: { ...identity, bodyFontSizePt: Number(e.target.value) || 10 } })}
                            />
                            <CustomSelect
                                label="Paragraf Hizalama"
                                value={identity.textAlign || 'justify'}
                                onChange={(val) => setConfig({ ...config, identity: { ...identity, textAlign: val as string } })}
                                options={[
                                    { value: 'justify', label: 'İki Yana Yaslı' },
                                    { value: 'left', label: 'Sola Yaslı' },
                                ]}
                            />
                            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                                <span className="text-xs font-medium text-slate-700">Sayfa Çerçevesi</span>
                                <Switch
                                    checked={Boolean(identity.pageBorderEnabled)}
                                    onChange={(checked) => setConfig({ ...config, identity: { ...identity, pageBorderEnabled: checked } })}
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
                            <div className="text-xs text-slate-600">
                                <strong>Aktif Logo Dosyası:</strong>{' '}
                                <code className="bg-slate-100 px-2 py-0.5 rounded text-slate-800">{identity.logoFilePath || '/uploads/assets/logo.png'}</code>
                            </div>
                            <Button
                                yetki={['ADMIN:PARAM_EDIT', 'AUDIT:GOVERNANCE_PUBLISH']}
                                size="sm"
                                variant="secondary"
                                leftIcon={<Upload size={14} />}
                                disabled={uploadingLogo}
                                onClick={() => {
                                    setPendingUploadFile(null);
                                    setUploadModalType('logo');
                                }}
                            >
                                {uploadingLogo ? 'Yükleniyor...' : 'Yeni Şirket Logosu Yükle (.png / .jpg)'}
                            </Button>
                        </div>
                    </SectionCard>

                    {/* Report Types & Prefixes Table */}
                    {!yalnizKimlik && <DataTable
                        title="Rapor Türleri ve Numara Kodları"
                        description="Rapor numarasının başındaki kod; kodu olmayan türde boş bırakın"
                        icon={Layers}
                        rowKey="key"
                        data={reportTypes}
                        paginated
                        itemsPerPage={10}
                        columns={[
                            {
                                key: 'key',
                                header: 'Anahtar',
                                align: 'left',
                                sortable: true,
                                render: (rt: any) => <span className="tabular-nums text-xs text-slate-500">{rt.key}</span>,
                            },
                            {
                                key: 'prefix',
                                header: 'Önek (3 Harf / Kodsuz)',
                                width: '160px',
                                align: 'left',
                                sortable: true,
                                render: (rt: any, idx: number) => (
                                    <div className="w-24">
                                        <FormInput
                                            type="text"
                                            maxLength={3}
                                            inputClassName="h-[34px] px-2 py-1 tabular-nums uppercase text-xs"
                                            value={rt.prefix ?? ''}
                                            placeholder="Kod Yok"
                                            onChange={(e) => {
                                                const next = [...reportTypes];
                                                const val = e.target.value.trim().toLocaleUpperCase('tr-TR');
                                                next[idx] = { ...rt, prefix: val || null };
                                                setConfig({ ...config, reportTypes: next });
                                            }}
                                        />
                                    </div>
                                ),
                            },
                            {
                                key: 'label',
                                header: 'Rapor Adı',
                                align: 'left',
                                sortable: true,
                                render: (rt: any, idx: number) => (
                                    <FormInput
                                        type="text"
                                        inputClassName="h-[34px] px-2.5 py-1 text-xs"
                                        value={rt.label || ''}
                                        onChange={(e) => {
                                            const next = [...reportTypes];
                                            next[idx] = { ...rt, label: e.target.value };
                                            setConfig({ ...config, reportTypes: next });
                                        }}
                                    />
                                ),
                            },
                            {
                                key: 'numberFormat',
                                header: 'Numara Biçimi',
                                align: 'left',
                                sortable: true,
                                render: (rt: any) => <span className="tabular-nums text-xs text-slate-500">{rt.numberFormat || '-'}</span>,
                            },
                        ]}
                    />}
                </div>
            )}

            {/* 2. Workflow, Independence & Gatekeepers */}
            {subTab === 'workflow' && (
                <SectionCard
                    title="İş Akışı ve Bağımsızlık Kuralları"
                    icon={<ShieldCheck size={16} />}
                    compact
                    bodyClassName="space-y-5"
                >

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormInput
                            label="Eski Birimini Denetleme Yasağı (yıl, en az 2)"
                            type="number"
                            min={2}
                            max={10}
                            value={workflow.coolingOffAssignmentYears ?? 2}
                            onChange={(e) => setConfig({ ...config, workflow: { ...workflow, coolingOffAssignmentYears: Math.max(2, Number(e.target.value) || 2) } })}
                        />
                        <FormInput
                            label="Danışmanlık Verilen Birimi Denetleme Yasağı (yıl, en az 1)"
                            type="number"
                            min={1}
                            max={10}
                            value={workflow.coolingOffConsultingYears ?? 1}
                            onChange={(e) => setConfig({ ...config, workflow: { ...workflow, coolingOffConsultingYears: Math.max(1, Number(e.target.value) || 1) } })}
                        />
                        <CustomSelect
                            label="Kritik ve Yüksek Bulguyu Kapatabilecek Rol"
                            value={workflow.criticalHighCloseMinRole || 'AUDIT_SUPERVISOR'}
                            onChange={(val) => setConfig({ ...config, workflow: { ...workflow, criticalHighCloseMinRole: val as string } })}
                            options={[
                                { value: 'AUDIT_SUPERVISOR', label: 'Gözetim Sorumlusu ve Üstü' },
                                { value: 'AUDIT_MANAGER', label: 'Yalnızca Kurul Müdürü' },
                            ]}
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                        {[
                            { key: 'requireIndependenceDeclaration', label: 'Saha çalışmasından önce bağımsızlık beyanı aransın' },
                            { key: 'requireApprovalForCleanDeclaration', label: 'Çatışma bildirilmeyen beyan da yönetici onayından geçsin' },
                            { key: 'requireApprovedProgramForFieldwork', label: 'Saha çalışmasından önce denetim programı iki kademede onaylansın' },
                            { key: 'requireWorkpaperSupervisorSignOff', label: 'Çalışma kâğıtlarında gözetim onayı aransın' },
                            { key: 'requireManagerApprovalForNotification', label: 'Bulgu tebliğinden önce Kurul Müdürü onaylasın' },
                            { key: 'requireJustificationOnStatusReturn', label: 'İade ve revizyonda gerekçe yazılsın' },
                            { key: 'enforceFourEyesOnApprovals', label: 'Hazırlayan kişi kendi işini onaylayamasın' },
                            { key: 'closingRequiresAllFindingsApproved', label: 'Denetim kapanmadan önce bütün bulgular onaylanmış olsun' },
                        ].map((item) => (
                            <div key={item.key} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200 gap-3">
                                <span className="text-xs font-medium text-slate-700">{item.label}</span>
                                <Switch
                                    checked={Boolean(workflow[item.key])}
                                    onChange={(checked) => setConfig({ ...config, workflow: { ...workflow, [item.key]: checked } })}
                                />
                            </div>
                        ))}
                    </div>
                </SectionCard>
            )}

            {/* 3. Finding Policy SLA Matrix & Year-End Blackout */}
            {subTab === 'findingPolicy' && (
                <SectionCard
                    title="Bulgu Giderme Süreleri ve Yıl Sonu Kısıtı"
                    icon={<Clock size={16} />}
                    compact
                    bodyClassName="space-y-5"
                >
                    <DataTable
                        rowKey="risk"
                        data={['Kritik', 'Yüksek', 'Orta', 'Düşük'].map((risk) => ({ risk }))}
                        columns={[
                            {
                                key: 'risk',
                                header: 'Risk Seviyesi',
                                align: 'left',
                                render: (row: { risk: string }) => (
                                    <span className="font-semibold text-slate-800">{row.risk}</span>
                                ),
                            },
                            ...solutionCategories.map((cat) => ({
                                key: cat,
                                header: `${cat} (Gün)`,
                                align: 'center' as const,
                                wrapHeader: true,
                                render: (row: { risk: string }) => (
                                    <div className="w-20 mx-auto">
                                        <FormInput
                                            type="number"
                                            min={0}
                                            inputClassName="h-[34px] px-2 py-1 text-xs tabular-nums text-center"
                                            value={findingPolicy.maxDaysMatrix?.[row.risk]?.[cat] ?? 0}
                                            onChange={(e) => {
                                                const nextMatrix = { ...(findingPolicy.maxDaysMatrix || {}) };
                                                nextMatrix[row.risk] = {
                                                    ...(nextMatrix[row.risk] || {}),
                                                    [cat]: Number(e.target.value) || 0,
                                                };
                                                setConfig({
                                                    ...config,
                                                    findingPolicy: { ...findingPolicy, maxDaysMatrix: nextMatrix },
                                                });
                                            }}
                                        />
                                    </div>
                                ),
                            })),
                        ]}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                        <FormInput
                            label="Şube Ek Termin Süresi (Gün)"
                            type="number"
                            min={0}
                            value={findingPolicy.branchBonusDays ?? 0}
                            onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, branchBonusDays: Number(e.target.value) || 0 } })}
                        />
                        <FormInput
                            label="Birim Aksiyon Planı Yanıt Süresi (İş Günü)"
                            type="number"
                            min={1}
                            value={findingPolicy.unitResponseDeadlineDays ?? 7}
                            onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, unitResponseDeadlineDays: Number(e.target.value) || 7 } })}
                        />
                        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-xs font-medium text-slate-700">Yıl Sonu Termin Kısıtı (Blackout)</span>
                            <Switch
                                checked={Boolean(findingPolicy.yearEndBlackoutEnabled)}
                                onChange={(checked) => setConfig({ ...config, findingPolicy: { ...findingPolicy, yearEndBlackoutEnabled: checked } })}
                            />
                        </div>
                    </div>

                    {findingPolicy.yearEndBlackoutEnabled && (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <FormInput
                                label="Başlangıç Ayı (1-12)"
                                type="number"
                                min={1}
                                max={12}
                                value={findingPolicy.yearEndBlackoutStartMonth ?? 12}
                                onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, yearEndBlackoutStartMonth: Number(e.target.value) || 12 } })}
                            />
                            <FormInput
                                label="Başlangıç Günü"
                                type="number"
                                min={1}
                                max={31}
                                value={findingPolicy.yearEndBlackoutStartDay ?? 1}
                                onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, yearEndBlackoutStartDay: Number(e.target.value) || 1 } })}
                            />
                            <FormInput
                                label="Bitiş Ayı (1-12)"
                                type="number"
                                min={1}
                                max={12}
                                value={findingPolicy.yearEndBlackoutEndMonth ?? 1}
                                onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, yearEndBlackoutEndMonth: Number(e.target.value) || 1 } })}
                            />
                            <FormInput
                                label="Bitiş Günü"
                                type="number"
                                min={1}
                                max={31}
                                value={findingPolicy.yearEndBlackoutEndDay ?? 15}
                                onChange={(e) => setConfig({ ...config, findingPolicy: { ...findingPolicy, yearEndBlackoutEndDay: Number(e.target.value) || 15 } })}
                            />
                        </div>
                    )}
                </SectionCard>
            )}

            {/* 4. Sampling & Quality Review Periods */}
            {subTab === 'sampling' && (
                <SectionCard
                    title="Denetim Sıklığı, Örnekleme Büyüklükleri ve Kalite Güvence Periyotları"
                    icon={<Layers size={16} />}
                    compact
                    bodyClassName="space-y-5"
                >

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <h5 className="text-xs font-semibold text-slate-700 mb-2">Risk Sınıfına Göre Denetim Periyodu (Yıl)</h5>
                            <div className="space-y-2">
                                {['Yüksek', 'Orta', 'Düşük'].map((r) => (
                                    <div key={r} className="grid grid-cols-3 gap-2 items-center bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                                        <span className="font-semibold text-slate-800">{r} Risk</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-slate-500">Şube:</span>
                                            <div className="w-16">
                                                <FormInput
                                                    type="number"
                                                    min={1}
                                                    inputClassName="px-2 py-1 text-xs"
                                                    value={samplingAndRisk.auditFrequencyYears?.[r]?.branch ?? 1}
                                                    onChange={(e) => {
                                                        const nextFreq = { ...(samplingAndRisk.auditFrequencyYears || {}) };
                                                        nextFreq[r] = { ...(nextFreq[r] || {}), branch: Number(e.target.value) || 1 };
                                                        setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, auditFrequencyYears: nextFreq } });
                                                    }}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-slate-500">GM:</span>
                                            <div className="w-16">
                                                <FormInput
                                                    type="number"
                                                    min={1}
                                                    inputClassName="px-2 py-1 text-xs"
                                                    value={samplingAndRisk.auditFrequencyYears?.[r]?.hq ?? 1}
                                                    onChange={(e) => {
                                                        const nextFreq = { ...(samplingAndRisk.auditFrequencyYears || {}) };
                                                        nextFreq[r] = { ...(nextFreq[r] || {}), hq: Number(e.target.value) || 1 };
                                                        setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, auditFrequencyYears: nextFreq } });
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div>
                            <h5 className="text-xs font-semibold text-slate-700 mb-2">Asgari Örnekleme Büyüklükleri</h5>
                            <div className="grid grid-cols-2 gap-2">
                                {Object.entries(samplingAndRisk.minSampleSizes || {}).map(([freq, count]: [string, any]) => (
                                    <div key={freq} className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                                        <span className="font-medium text-slate-700">{freq}</span>
                                        <div className="w-16">
                                            <FormInput
                                                type="number"
                                                min={1}
                                                inputClassName="px-2 py-1 text-xs tabular-nums"
                                                value={count}
                                                onChange={(e) => {
                                                    const nextSizes = { ...(samplingAndRisk.minSampleSizes || {}), [freq]: Number(e.target.value) || 1 };
                                                    setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, minSampleSizes: nextSizes } });
                                                }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                        <FormInput
                            label="İç Kalite Değerlendirme Periyodu (Yıl)"
                            type="number"
                            min={1}
                            value={samplingAndRisk.internalQualityReviewYears ?? 1}
                            onChange={(e) => setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, internalQualityReviewYears: Number(e.target.value) || 1 } })}
                        />
                        <FormInput
                            label="Dış Kalite Değerlendirme Periyodu (Yıl)"
                            type="number"
                            min={1}
                            value={samplingAndRisk.externalQualityReviewYears ?? 5}
                            onChange={(e) => setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, externalQualityReviewYears: Number(e.target.value) || 5 } })}
                        />
                        <FormInput
                            label="Yıllık Mesleki Eğitim Hedefi (saat)"
                            type="number"
                            min={0}
                            value={samplingAndRisk.annualCpeTargetHours ?? 40}
                            onChange={(e) => setConfig({ ...config, samplingAndRisk: { ...samplingAndRisk, annualCpeTargetHours: Number(e.target.value) || 0 } })}
                        />
                    </div>
                </SectionCard>
            )}

            {/* 5. Version History & Rollback */}
            {subTab === 'versions' && (
                <SectionCard
                    title="Sürüm Geçmişi"
                    icon={<History size={16} />}
                    compact
                    actions={
                        <Button size="sm" variant="secondary" leftIcon={<RefreshCw size={14} />} onClick={loadGovernanceData}>
                            Yenile
                        </Button>
                    }
                >
                    <div className="divide-y divide-slate-100">
                        {versions.map((v: any) => (
                            <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="tabular-nums text-xs font-bold px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                                            v{v.versionNumber}
                                        </span>
                                        <span className="font-semibold text-sm text-slate-800">{v.title}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                            v.status === 'ACTIVE'
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {v.status === 'ACTIVE' ? 'Yürürlükte' : v.status === 'DRAFT' ? 'Taslak' : 'Arşiv'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                        {v.changeSummary || 'Açıklama yok'} • Hazırlayan: {v.createdByName || 'Sistem'} •{' '}
                                        {v.publishedAt ? <DateDisplay date={v.publishedAt} /> : 'Taslak'}
                                    </p>
                                </div>
                                {v.status === 'DRAFT' && (
                                    <Button
                                        yetki="AUDIT:GOVERNANCE_PUBLISH"
                                        size="sm"
                                        disabled={saving}
                                        onClick={() => handlePublishDraft(v.id, v.versionNumber)}
                                    >
                                        Yayımla
                                    </Button>
                                )}
                                {v.status === 'ARCHIVED' && (
                                    <Button
                                        yetki="AUDIT:GOVERNANCE_PUBLISH"
                                        size="sm"
                                        variant="secondary"
                                        leftIcon={<RotateCcw size={14} />}
                                        disabled={saving}
                                        onClick={() => handleRollbackVersion(v.id, v.versionNumber)}
                                    >
                                        Bu Sürüme Dön
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>
                </SectionCard>
            )}

            {/* 6. System Integrity Diagnostics & Self-Heal */}
            {subTab === 'diagnostics' && (
                <SectionCard
                    title="Kayıt Kontrolü ve Onarım"
                    subtitle="İşlem kayıtlarının değiştirilmediğini, gözden geçirme tarihi dolan mevzuatı, denetim ekiplerini ve süresi geçen bulguları kontrol eder."
                    icon={<Wrench size={16} />}
                    compact
                    bodyClassName="space-y-4"
                    actions={
                        <>
                            <Button
                                size="sm"
                                variant="secondary"
                                leftIcon={<RefreshCw size={14} />}
                                disabled={runningDiagnostics || runningSelfHeal}
                                onClick={handleRunDiagnostics}
                            >
                                {runningDiagnostics ? 'Taranıyor...' : 'Kontrol Et'}
                            </Button>
                            <Button
                                size="sm"
                                variant="primary"
                                leftIcon={<Wrench size={14} />}
                                disabled={runningSelfHeal || runningDiagnostics}
                                onClick={handleRunSelfHeal}
                            >
                                {runningSelfHeal ? 'Onarılıyor...' : 'Onar'}
                            </Button>
                        </>
                    }
                >

                    {!diagnostics ? (
                        <Alert
                            variant="info"
                            title="Henüz kontrol yapılmadı"
                            description="Kayıtların tutarlılığını görmek için Kontrol Et düğmesine basın."
                        />
                    ) : (
                        <div className="space-y-3">
                            <div className="text-xs text-slate-600 flex items-center gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                <span><strong>İşlem:</strong> {diagnostics.dryRun ? 'Yalnızca kontrol' : 'Onarım yapıldı'}</span>
                                <span><strong>Toplam Tespit:</strong> {diagnostics.summary?.issuesFound ?? 0}</span>
                                <span><strong>Onarılan Kayıt:</strong> {diagnostics.summary?.repaired ?? 0}</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {(diagnostics.findings || []).map((chk: any, i: number) => (
                                    <div key={chk.code || i} className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-xs text-slate-800">{chk.title}</span>
                                            {chk.affectedCount === 0 ? (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                                    <CheckCircle2 size={12} /> Tutarlı
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                                                    <AlertTriangle size={12} /> {chk.affectedCount} Tespit / {chk.repairedCount} Onarıldı
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-600">{chk.details}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </SectionCard>
            )}

            <Modal
                isOpen={uploadModalType !== null}
                onClose={() => {
                    setUploadModalType(null);
                    setPendingUploadFile(null);
                }}
                title={uploadModalType === 'bundle' ? 'Parametre Dosyası Yükle' : 'Yeni Şirket Logosu Yükle (.png / .jpg)'}
                size="md"
                footer={
                    <div className="flex justify-end gap-2 w-full">
                        <Button
                            variant="secondary"
                            onClick={() => {
                                setUploadModalType(null);
                                setPendingUploadFile(null);
                            }}
                        >
                            İptal
                        </Button>
                        <Button
                            variant="primary"
                            disabled={!pendingUploadFile || saving || uploadingLogo}
                            isLoading={saving || uploadingLogo}
                            onClick={() => {
                                if (!pendingUploadFile) return;
                                if (uploadModalType === 'bundle') {
                                    handleImportBundleFile(pendingUploadFile);
                                } else {
                                    handleUploadLogoFile(pendingUploadFile);
                                }
                            }}
                        >
                            Yükle ve Uygula
                        </Button>
                    </div>
                }
            >
                <FileUpload
                    multiple={false}
                    accept={uploadModalType === 'bundle' ? '.json' : '.png,.jpg,.jpeg'}
                    maxSizeMB={10}
                    label={uploadModalType === 'bundle' ? 'Parametre dosyası (.json)' : 'Şirket Logosu (.png, .jpg)'}
                    description={
                        uploadModalType === 'bundle'
                            ? 'Bu ekrandan indirilen parametre dosyasını sürükleyin veya seçin'
                            : 'Rapor başlıklarında ve sol menüde kullanılacak kurumsal logoyu sürükleyin veya seçin'
                    }
                    onFileSelect={(files) => setPendingUploadFile(files?.[0] || null)}
                />
            </Modal>

            <ConfirmModal
                isOpen={!!rollbackTarget}
                onClose={() => setRollbackTarget(null)}
                onConfirm={confirmRollbackVersion}
                title="Eski Sürüme Dön"
                message={`${rollbackTarget?.versionNo}. sürüm yeniden yürürlüğe girsin mi?`}
                confirmText="Yürürlüğe Al"
                variant="warning"
                isLoading={saving}
            />
        </div>
    );
}

export default function KurumParametreleriPage() {
    return (
        <KurumParametreleri />
    );
}
