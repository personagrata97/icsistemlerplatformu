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
import { useRouter } from 'next/navigation';

type SubSection = 'identity' | 'workflow' | 'findingPolicy' | 'sampling' | 'versions' | 'diagnostics';

export default function GovernanceEngineTab() {
    const { showToast } = useToast();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [subTab, setSubTab] = useState<SubSection>('identity');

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
            setActiveVersion(cfgRes);
            setConfig(resolvedCfg);
            setFrontendGovernanceConfig(resolvedCfg);
            setVersions(Array.isArray(versRes) ? versRes : []);
        } catch (err: any) {
            showToast(err?.message || 'Yönetişim ayarları yüklenemedi', 'error');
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
                config,
                title: versionTitle.trim() || `Yönetişim Güncellemesi (${formatDate(new Date())})`,
                changeSummary: changeSummary.trim() || 'Yönetici paneli üzerinden parametre güncellemesi yapıldı.',
                publish: true,
            });
            showToast('Yeni yönetişim versiyonu kaydedildi ve yayına alındı.', 'success');
            setVersionTitle('');
            setChangeSummary('');
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Yönetişim yapılandırması kaydedilemedi', 'error');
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
            showToast(err?.message || 'Paket dışa aktarılamadı', 'error');
        }
    };

    const handleImportBundleFile = async (file: File) => {
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            setSaving(true);
            await auditApi.importGovernanceBundle(parsed);
            showToast('Yönetişim paketi doğrulandı ve yeni versiyon olarak yüklendi.', 'success');
            setUploadModalType(null);
            setPendingUploadFile(null);
            await loadGovernanceData();
        } catch (err: any) {
            showToast(err?.message || 'Paket içe aktarılırken hata oluştu (geçerli JSON ve SHA-256 hash kontrol ediniz).', 'error');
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
        return <LoadingState message="Kurumsal yönetişim parametreleri yükleniyor..." />;
    }

    const identity = config.identity || {};
    const workflow = config.workflow || {};
    const findingPolicy = config.findingPolicy || {};
    const samplingAndRisk = config.samplingAndRisk || {};
    const reportTypes = Array.isArray(config.reportTypes) ? config.reportTypes : [];
    const solutionCategories: string[] = Array.isArray(findingPolicy.solutionCategories) ? findingPolicy.solutionCategories : [];

    const navItems: { id: SubSection; label: string; icon: any }[] = [
        { id: 'identity', label: 'Kurum Kimliği ve Rapor Standardı', icon: Building2 },
        { id: 'workflow', label: 'İş Akışı ve Onay Kuralları', icon: ShieldCheck },
        { id: 'findingPolicy', label: 'Bulgu SLA Matrisi ve Takvim', icon: Clock },
        { id: 'sampling', label: 'Örnekleme ve Kalite Periyotları', icon: Layers },
        { id: 'versions', label: `Versiyon Geçmişi (${versions.length})`, icon: History },
        { id: 'diagnostics', label: 'Sistem Bütünlüğü ve Bakım', icon: Wrench },
    ];

    return (
        <div className="space-y-6">
            {/* Top Status & Publish Bar */}
            <SectionCard
                title={`Merkezi Parametre ve Kurumsal Yönetişim Motoru (Aktif: v${activeVersion?.versionNumber || 1})`}
                subtitle="Şirket içi kapalı ağ yapısında çalışır; kurum adı, logo, rapor standartları, onay kapıları ve SLA süreleri yazılım müdahalesi olmadan güncellenir."
                icon={<Building2 size={16} />}
                compact
                actions={
                    <>
                        <Button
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
                            Paketi Dışa Aktar (JSON)
                        </Button>
                        <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Upload size={14} />}
                            onClick={() => {
                                setPendingUploadFile(null);
                                setUploadModalType('bundle');
                            }}
                        >
                            Paketten Yükle
                        </Button>
                        <Button
                            size="sm"
                            variant="primary"
                            leftIcon={<Save size={15} />}
                            disabled={saving}
                            onClick={handlePublishConfig}
                        >
                            {saving ? 'Kaydediliyor...' : 'Kaydet ve Yayınla'}
                        </Button>
                    </>
                }
            >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FormInput
                        label="Versiyon Başlığı (Opsiyonel)"
                        value={versionTitle}
                        onChange={(e) => setVersionTitle(e.target.value)}
                        placeholder="Örn: 2026 Prosedür Revizyonu"
                    />
                    <FormInput
                        label="Değişiklik Özeti / Gerekçesi"
                        value={changeSummary}
                        onChange={(e) => setChangeSummary(e.target.value)}
                        placeholder="Örn: Soğuma süresi ve kritik bulgu SLA güncellemesi"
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
                        title="Kurum Kimliği ve Rapor Tasarım Standardı"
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
                                label="Kurum Tam Ünvanı"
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
                                label="Birim Başkanı Ünvanı"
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
                                label="Yazı Tipi (PDF & Word)"
                                value={identity.fontFamily || 'Arial'}
                                onChange={(val) => setConfig({ ...config, identity: { ...identity, fontFamily: val as string } })}
                                options={[
                                    { value: 'Arial', label: 'Arial (Kurumsal Standart)' },
                                    { value: 'Calibri', label: 'Calibri' },
                                    { value: 'Times New Roman', label: 'Times New Roman' },
                                ]}
                            />
                            <FormInput
                                label="Gövde Punto Boyutu (pt)"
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
                                    { value: 'justify', label: 'İki Yana Yaslı (Justify)' },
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
                    <DataTable
                        title="Rapor Türleri ve Numaralandırma Önekleri"
                        description="Standart 3 harf / kodu olmayanlar boş bırakılır"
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
                                header: 'Numara Formatı',
                                align: 'left',
                                sortable: true,
                                render: (rt: any) => <span className="tabular-nums text-xs text-slate-500">{rt.numberFormat || '- (Kodsuz)'}</span>,
                            },
                        ]}
                    />
                </div>
            )}

            {/* 2. Workflow, Independence & Gatekeepers */}
            {subTab === 'workflow' && (
                <SectionCard
                    title="İş Akışı, Bağımsızlık Süreleri ve Kontrol Kapıları"
                    icon={<ShieldCheck size={16} />}
                    compact
                    bodyClassName="space-y-5"
                >

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormInput
                            label="Eski Birimde Denetim Soğuma Süresi (Yıl - En Az 2)"
                            type="number"
                            min={2}
                            max={10}
                            value={workflow.coolingOffAssignmentYears ?? 2}
                            onChange={(e) => setConfig({ ...config, workflow: { ...workflow, coolingOffAssignmentYears: Math.max(2, Number(e.target.value) || 2) } })}
                        />
                        <FormInput
                            label="Danışmanlık Sonrası Güvence Denetimi Yasağı (Yıl - En Az 1)"
                            type="number"
                            min={1}
                            max={10}
                            value={workflow.coolingOffConsultingYears ?? 1}
                            onChange={(e) => setConfig({ ...config, workflow: { ...workflow, coolingOffConsultingYears: Math.max(1, Number(e.target.value) || 1) } })}
                        />
                        <CustomSelect
                            label="Kritik/Yüksek Bulgu Kapanış Yetki Eşiği"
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
                            { key: 'requireIndependenceDeclaration', label: 'Saha çalışması öncesi bağımsızlık beyanı zorunluluğu' },
                            { key: 'requireApprovedProgramForFieldwork', label: 'Saha çalışmasına geçişte 2 kademeli onaylı program zorunluluğu' },
                            { key: 'requireWorkpaperSupervisorSignOff', label: 'Çalışma kağıtlarında gözetim onayı zorunluluğu' },
                            { key: 'requireManagerApprovalForNotification', label: 'Bulgu tebliği öncesi Kurul Müdürü onayı zorunluluğu' },
                            { key: 'requireJustificationOnStatusReturn', label: 'Aşama iade ve revizyon işlemlerinde gerekçe zorunluluğu' },
                            { key: 'enforceFourEyesOnApprovals', label: 'Hazırlayan / inceleyen / onaylayan ayrımı (4 Göz İlkesi)' },
                            { key: 'closingRequiresAllFindingsApproved', label: 'Denetim kapanışı öncesi tüm bulguların onaylı olması şartı' },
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
                    title="Bulgu Azami Termin (SLA) Matrisi ve Yıl Sonu Kısıtı"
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
                            label="Yıllık Sürekli Eğitim (CPE) Hedefi (Saat)"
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
                    title="Yönetişim Yapılandırma Versiyon Geçmişi"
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
                                            {v.status === 'ACTIVE' ? 'Aktif' : v.status}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                        {v.changeSummary || 'Açıklama yok'} • Hazırlayan: {v.createdByName || 'Sistem'} •{' '}
                                        {v.publishedAt ? <DateDisplay date={v.publishedAt} /> : 'Taslak'}
                                    </p>
                                </div>
                                {v.status !== 'ACTIVE' && (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        leftIcon={<RotateCcw size={14} />}
                                        disabled={saving}
                                        onClick={() => handleRollbackVersion(v.id, v.versionNumber)}
                                    >
                                        Bu Versiyona Dön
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
                    title="Sistem Bütünlüğü Denetimi ve Tutarlılık Onarımı"
                    subtitle="Denetim izi hash zincirini, süresi dolan mevzuat inceleme tarihlerini, ekip senkronizasyonunu ve termin tarihi geçen bulguları kontrol eder."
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
                                {runningDiagnostics ? 'Taranıyor...' : 'Bütünlüğü Denetle'}
                            </Button>
                            <Button
                                size="sm"
                                variant="primary"
                                leftIcon={<Wrench size={14} />}
                                disabled={runningSelfHeal || runningDiagnostics}
                                onClick={handleRunSelfHeal}
                            >
                                {runningSelfHeal ? 'Onarılıyor...' : 'Otomatik Onarımı Çalıştır'}
                            </Button>
                        </>
                    }
                >

                    {!diagnostics ? (
                        <Alert
                            variant="info"
                            title="Henüz Tarama Yapılmadı"
                            description="Veritabanı ve iş akışı kayıtlarının tutarlılığını görmek için 'Bütünlüğü Denetle' butonuna basınız."
                        />
                    ) : (
                        <div className="space-y-3">
                            <div className="text-xs text-slate-600 flex items-center gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                <span><strong>Mod:</strong> {diagnostics.dryRun ? 'Salt Okunur Kontrol' : 'Otomatik Onarım Uygulandı'}</span>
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
                title={uploadModalType === 'bundle' ? 'Yönetişim Paketi İçe Aktar (.json)' : 'Yeni Şirket Logosu Yükle (.png / .jpg)'}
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
                    label={uploadModalType === 'bundle' ? 'Yönetişim Paketi Dosyası (.json)' : 'Şirket Logosu (.png, .jpg)'}
                    description={
                        uploadModalType === 'bundle'
                            ? 'SHA-256 doğrulamalı kurumsal yönetişim paketini (.json) sürükleyin veya seçin'
                            : 'Rapor başlıklarında ve sol menüde kullanılacak kurumsal logoyu sürükleyin veya seçin'
                    }
                    onFileSelect={(files) => setPendingUploadFile(files?.[0] || null)}
                />
            </Modal>

            <ConfirmModal
                isOpen={!!rollbackTarget}
                onClose={() => setRollbackTarget(null)}
                onConfirm={confirmRollbackVersion}
                title="Versiyon Geri Yükleme Onayı"
                message={`v${rollbackTarget?.versionNo} yapılandırmasını tekrar aktif hale getirmek istediğinize emin misiniz?`}
                confirmText="Aktif Et"
                variant="warning"
                isLoading={saving}
            />
        </div>
    );
}
