'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    LayoutDashboard,
    Briefcase,
    AlertTriangle,
    Calendar,
    GraduationCap,
    Clock,
    FileText,
    Download,
    Plus,
    Mail,
    Phone,
    Building2,
    BadgeCheck,
} from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import LoadingState from '@/components/ui/LoadingState';
import RefreshButton from '@/components/ui/RefreshButton';
import { useToast } from '@/components/Toast';
import { profileApi, type ProfileModuleKey, type ProfileWorkspaceData } from '@/lib/profile-api';
import { exportPersonalCvPdf } from '@/lib/profile-cv-pdf';
import { getUserErrorMessage } from '@/lib/error-utils';
import {
    ProfileOverviewTab,
    ProfileTasksTab,
    ProfileTrackingTab,
} from './ProfileOverviewAndWorkTab';
import { ProfileLeavesTab, ProfileTrainingTab } from './ProfileLeavesAndTrainingTab';
import { ProfileTimesheetTab } from './ProfileTimesheetTab';
import { ProfileCvSecurityTab } from './ProfileCvSecurityTab';

const MODULE_SUBTITLES: Record<ProfileModuleKey, string> = {
    audit: 'Görevler, bulgu takipleri, efor, izin ve özgeçmiş yönetimi',
    control: 'Kontrol görevleri, testler, eksiklik takibi, izin ve özgeçmiş yönetimi',
    risk: 'Risk uyarıları, aksiyon takibi, izin ve özgeçmiş yönetimi',
    sanction: 'Eşleşme incelemeleri, EDD dosyaları, izin ve özgeçmiş yönetimi',
    portal: 'Birim aksiyonları, izin talepleri ve kişisel profil yönetimi',
};

const MODULE_TRACKING_LABELS: Record<ProfileModuleKey, string> = {
    audit: 'Bulgularım & Takipler',
    control: 'Eksikliklerim',
    risk: 'Aksiyonlarım',
    sanction: 'EDD & Kararlarım',
    portal: 'Kontrol Eksiklikleri',
};

export default function ModuleProfileWorkspace({ module }: { module: ProfileModuleKey }) {
    const { showToast } = useToast();
    const [workspace, setWorkspace] = useState<ProfileWorkspaceData | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<string>('overview');
    const [exportingPdf, setExportingPdf] = useState(false);
    const [openLeaveFromHero, setOpenLeaveFromHero] = useState(false);

    const loadWorkspace = useCallback(async (showSpinner = false) => {
        try {
            if (showSpinner) setLoading(true);
            const data = await profileApi.getWorkspace(module);
            setWorkspace(data);
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Çalışma alanı verileri yüklenemedi.'), 'error');
        } finally {
            setLoading(false);
        }
    }, [module, showToast]);

    useEffect(() => {
        loadWorkspace(true);
    }, [loadWorkspace]);

    const handleDownloadCv = async () => {
        if (!workspace) return;
        setExportingPdf(true);
        try {
            await exportPersonalCvPdf(workspace);
            showToast('Kurumsal Özgeçmiş PDF indirildi.', 'success');
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Özgeçmiş PDF oluşturulamadı.'), 'error');
        } finally {
            setExportingPdf(false);
        }
    };

    if (loading && !workspace) {
        return <LoadingState message="Veriler yükleniyor..." />;
    }

    if (!workspace) {
        return (
            <div className="p-6">
                <PageHeader title="Çalışma Alanım" subtitle={MODULE_SUBTITLES[module]} />
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                    <p className="text-sm text-slate-500 mb-4">Kişisel çalışma alanı verileri şu an yüklenemedi.</p>
                    <Button type="button" variant="primary" onClick={() => loadWorkspace(true)}>
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    const p = workspace.profile;
    const initials = (p.displayName || p.username || 'K')
        .split(' ')
        .map((s) => s[0])
        .slice(0, 2)
        .join('')
        .toLocaleUpperCase('tr-TR');

    const pendingTotal =
        (workspace.moduleData.queue.revisionCount || 0) +
        (workspace.moduleData.queue.approvalCount || 0);

    const tabs = [
        { id: 'overview', label: 'Genel Bakış & Performans', icon: LayoutDashboard },
        { id: 'tasks', label: 'Görevlerim', icon: Briefcase, badge: workspace.moduleData.tasks.length || undefined },
        { id: 'tracking', label: MODULE_TRACKING_LABELS[module], icon: AlertTriangle, badge: workspace.moduleData.findings.length || undefined },
        { id: 'timesheet', label: module === 'audit' || module === 'control' ? 'Efor & Takvimim' : 'Takvimim', icon: Clock },
        { id: 'leaves', label: 'İzinlerim', icon: Calendar },
        { id: 'training', label: 'Eğitim & CPE', icon: GraduationCap },
        { id: 'cv', label: 'Özgeçmiş & Güvenlik', icon: FileText },
    ];

    return (
        <div className="space-y-5 pb-10">
            <PageHeader
                title="Çalışma Alanım"
                subtitle={MODULE_SUBTITLES[module]}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <RefreshButton onClick={() => loadWorkspace(false)} />
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            leftIcon={<Plus size={14} />}
                            onClick={() => {
                                setActiveTab('leaves');
                                setOpenLeaveFromHero(true);
                            }}
                        >
                            İzin Talebi
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            leftIcon={<Download size={14} />}
                            isLoading={exportingPdf}
                            onClick={handleDownloadCv}
                        >
                            Özgeçmiş PDF
                        </Button>
                    </div>
                }
            />

            {/* Kişisel Kimlik & Kıdem Şeridi */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-lg font-bold shrink-0">
                        {initials}
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-slate-900 truncate">{p.displayName}</h2>
                            {p.title && (
                                <Badge variant="primary" size="sm">
                                    {p.title}
                                </Badge>
                            )}
                            {p.registerNumber && (
                                <Badge variant="secondary" size="sm" className="tabular-nums">
                                    Sicil: {p.registerNumber}
                                </Badge>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                            {p.department && (
                                <span className="inline-flex items-center gap-1">
                                    <Building2 size={13} className="text-slate-400" />
                                    {p.department}
                                </span>
                            )}
                            {p.email && (
                                <span className="inline-flex items-center gap-1">
                                    <Mail size={13} className="text-slate-400" />
                                    {p.email}
                                </span>
                            )}
                            {p.phoneNumber && (
                                <span className="inline-flex items-center gap-1">
                                    <Phone size={13} className="text-slate-400" />
                                    {p.phoneNumber}
                                </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                                <BadgeCheck size={13} className="text-primary" />
                                Kıdem: <strong className="text-slate-700">{p.seniorityLabel}</strong>
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(p.roleNames.length > 0 ? p.roleNames : p.roles).slice(0, 3).map((r) => (
                        <Badge key={r} variant="gray" size="sm">
                            {r}
                        </Badge>
                    ))}
                    {pendingTotal > 0 && (
                        <Badge variant="warning" size="sm">
                            {pendingTotal} Bekleyen İşlem
                        </Badge>
                    )}
                </div>
            </div>

            {/* 7 Sekmeli Merkezi Navigasyon */}
            <div className="overflow-x-auto pb-1">
                <SegmentedTabs
                    tabs={tabs}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />
            </div>

            {/* Aktif Sekme İçeriği */}
            {activeTab === 'overview' && <ProfileOverviewTab workspace={workspace} />}
            {activeTab === 'tasks' && <ProfileTasksTab workspace={workspace} />}
            {activeTab === 'tracking' && <ProfileTrackingTab workspace={workspace} />}
            {activeTab === 'timesheet' && <ProfileTimesheetTab workspace={workspace} onRefresh={() => loadWorkspace(false)} />}
            {activeTab === 'leaves' && (
                <ProfileLeavesTab
                    workspace={workspace}
                    onRefresh={() => loadWorkspace(false)}
                    externalOpenCreate={openLeaveFromHero}
                    onCloseExternalCreate={() => setOpenLeaveFromHero(false)}
                />
            )}
            {activeTab === 'training' && <ProfileTrainingTab workspace={workspace} onRefresh={() => loadWorkspace(false)} />}
            {activeTab === 'cv' && <ProfileCvSecurityTab workspace={workspace} onRefresh={() => loadWorkspace(false)} />}
        </div>
    );
}
