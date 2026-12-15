'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
    Activity,
    Briefcase,
    AlertTriangle,
    CheckCircle2,
    Clock,
    ExternalLink,
    FileText,
    ShieldAlert,
    Search,
} from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import SectionHeader from '@/components/ui/SectionHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import DataTable from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import EmptyState from '@/components/ui/EmptyState';
import PageToolbar from '@/components/ui/PageToolbar';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { DateDisplay } from '@/components/ui/DateDisplay';
import type { ProfileModuleKey, ProfileWorkspaceData } from '@/lib/profile-api';

const MODULE_LABELS: Record<
    ProfileModuleKey,
    {
        tasksTitle: string;
        tasksSubtitle: string;
        findingsTitle: string;
        findingsSubtitle: string;
        queueAssignedLabel: string;
        queueRevisionLabel: string;
        queueApprovalLabel: string;
    }
> = {
    audit: {
        tasksTitle: 'Üzerimdeki Denetimler',
        tasksSubtitle: 'Atandığınız denetim görevleri ve gözetim sorumlulukları',
        findingsTitle: 'Bulgularım ve Aksiyon Takipleri',
        findingsSubtitle: 'Sorumluluğunuzdaki bulgular ve aksiyon vadeleri',
        queueAssignedLabel: 'Üzerimdeki Denetimler',
        queueRevisionLabel: 'Revizyon Bekleyenler',
        queueApprovalLabel: 'Onayım Bekleyenler',
    },
    control: {
        tasksTitle: 'Kontroller ve Testler',
        tasksSubtitle: 'Sorumlu olduğunuz kontroller ve yürütülen testler',
        findingsTitle: 'Kontrol Eksiklikleri',
        findingsSubtitle: 'Takip ettiğiniz eksiklikler ve mutabakat süreçleri',
        queueAssignedLabel: 'Kontrol ve Testler',
        queueRevisionLabel: 'Uyuşmazlıklar',
        queueApprovalLabel: 'Kanıt Onayları',
    },
    risk: {
        tasksTitle: 'Atanan Risk Uyarıları',
        tasksSubtitle: 'Limit aşımları ve erken uyarı kayıtları',
        findingsTitle: 'Risk Aksiyonları',
        findingsSubtitle: 'Sorumlu olduğunuz aksiyonlar ve termin tarihleri',
        queueAssignedLabel: 'Açık Uyarılar',
        queueRevisionLabel: 'İade Edilenler',
        queueApprovalLabel: 'Kanıt Onayları',
    },
    sanction: {
        tasksTitle: 'Eşleşmeler ve Taramalar',
        tasksSubtitle: 'İnceleme bekleyen yaptırım eşleşmeleri ve tarama kayıtları',
        findingsTitle: 'EDD Dosyaları',
        findingsSubtitle: 'İncelenen yüksek riskli müşteri kayıtları',
        queueAssignedLabel: 'Açık Eşleşmeler',
        queueRevisionLabel: 'İade Edilenler',
        queueApprovalLabel: 'EDD Üst Onayları',
    },
    portal: {
        tasksTitle: 'Birim Denetim Bulguları',
        tasksSubtitle: 'Birime tebliğ edilen açık denetim bulguları',
        findingsTitle: 'Birim Kontrol Eksiklikleri',
        findingsSubtitle: 'Birime iletilen iç kontrol eksiklikleri',
        queueAssignedLabel: 'Açık Kayıtlar',
        queueRevisionLabel: 'Revizyon Bekleyenler',
        queueApprovalLabel: 'Onay Bekleyenler',
    },
};

const KPI_ICONS = [Briefcase, AlertTriangle, Clock, CheckCircle2];

export function ProfileOverviewTab({ workspace }: { workspace: ProfileWorkspaceData }) {
    const router = useRouter();
    const labels = MODULE_LABELS[workspace.module];
    const { kpis, queue, tasks, findings } = workspace.moduleData;

    const upcomingDeadlines = useMemo(() => {
        const now = new Date();
        return findings
            .filter((f) => f.dueDate && !['Kapalı', 'Kapatıldı', 'Tamamlandı', 'İptal'].includes(f.status))
            .map((f) => ({
                ...f,
                daysLeft: Math.ceil((new Date(f.dueDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
            }))
            .sort((a, b) => a.daysLeft - b.daysLeft)
            .slice(0, 6);
    }, [findings]);

    return (
        <div className="space-y-6">
            {/* Performans & Süre KPI Kartları */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {kpis.map((kpi, idx) => {
                    const Icon = KPI_ICONS[idx % KPI_ICONS.length];
                    return (
                        <StatCard
                            key={kpi.key}
                            title={kpi.label}
                            value={kpi.value}
                            subtext={kpi.unit}
                            icon={Icon}
                            color={(kpi.color as any) || 'emerald'}
                            infoTooltip={kpi.tooltip}
                        />
                    );
                })}
            </div>

            {/* Kişisel Çalışma ve Onay Kuyruğu (Tüm Modüllerle Uyumlu Merkezi Kart) */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <SectionHeader
                    title="Kişisel Çalışma ve Onay Kuyruğu"
                    subtitle="Atanan işler, revizyon iadeleri ve onay bekleyen kayıtlar"
                    icon={Activity}
                    rightContent={
                        <div className="flex flex-wrap gap-2 text-xs">
                            {queue.revisionCount > 0 && (
                                <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-semibold">
                                    {queue.revisionCount} {labels.queueRevisionLabel}
                                </span>
                            )}
                            {queue.approvalCount > 0 && (
                                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                                    {queue.approvalCount} {labels.queueApprovalLabel}
                                </span>
                            )}
                            {queue.revisionCount === 0 && queue.approvalCount === 0 && (
                                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                    Bekleyen acil onay yok
                                </span>
                            )}
                        </div>
                    }
                />

                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Kolon 1: Aktif Görevlerim */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                            <span>{labels.queueAssignedLabel}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-[11px]">{tasks.length}</span>
                        </div>
                        {tasks.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">Üzerinize atanmış aktif görev bulunmuyor.</p>
                        ) : (
                            <div className="space-y-1.5 max-h-56 overflow-y-auto px-1.5 py-1 -mx-1.5">
                                {tasks.slice(0, 6).map((item: any) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => item.href && router.push(item.href)}
                                        className="w-full text-left p-2.5 rounded-lg bg-white border border-slate-200 hover:border-primary/50 hover:shadow-xs transition-all text-xs"
                                    >
                                        <div className="font-semibold text-slate-800 truncate">{item.title}</div>
                                        <div className="text-[11px] text-slate-500 flex items-center justify-between mt-1 gap-2">
                                            <span className="tabular-nums font-medium truncate">{item.code}</span>
                                            <StatusBadge value={item.status} size="sm" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Kolon 2: Revizyon / İade Edilenler */}
                    <div className="rounded-xl border border-red-200/80 bg-red-50/30 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-red-800 flex items-center justify-between">
                            <span>{labels.queueRevisionLabel}</span>
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px]">{queue.revisions.length}</span>
                        </div>
                        {queue.revisions.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">Revizyon bekleyen kaydınız bulunmuyor.</p>
                        ) : (
                            <div className="space-y-1.5 max-h-56 overflow-y-auto px-1.5 py-1 -mx-1.5">
                                {queue.revisions.slice(0, 6).map((rev: any) => (
                                    <button
                                        key={rev.id}
                                        type="button"
                                        onClick={() => rev.href && router.push(rev.href)}
                                        className="w-full text-left p-2.5 rounded-lg bg-white border border-red-200 hover:border-red-400 transition-all text-xs"
                                    >
                                        <div className="font-semibold text-slate-800 truncate">
                                            {rev.type}: {rev.title}
                                        </div>
                                        <div className="text-[11px] text-red-600 truncate mt-1">{rev.note}</div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Kolon 3: Onayım Bekleyenler */}
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-amber-900 flex items-center justify-between">
                            <span>{labels.queueApprovalLabel}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px]">{queue.approvals.length}</span>
                        </div>
                        {queue.approvals.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">Onayınızı bekleyen kayıt bulunmuyor.</p>
                        ) : (
                            <div className="space-y-1.5 max-h-56 overflow-y-auto px-1.5 py-1 -mx-1.5">
                                {queue.approvals.slice(0, 6).map((app: any) => (
                                    <button
                                        key={app.id}
                                        type="button"
                                        onClick={() => app.href && router.push(app.href)}
                                        className="w-full text-left p-2.5 rounded-lg bg-white border border-amber-200 hover:border-amber-400 transition-all text-xs"
                                    >
                                        <div className="font-semibold text-slate-800 truncate">
                                            {app.type}: {app.title}
                                        </div>
                                        <div className="text-[11px] text-amber-700 flex items-center justify-between mt-1">
                                            <span>{app.status}</span>
                                            {app.risk && <StatusBadge value={app.risk} type="risk" size="sm" />}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Alt Satır: Yaklaşan Terminler + Kişisel İzin/CPE Özet Bandı */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <SectionHeader
                        title="Yaklaşan ve Geciken Terminler"
                        subtitle="Açık kayıtların vade takibi"
                        icon={Clock}
                    />
                    <div className="p-4">
                        {upcomingDeadlines.length === 0 ? (
                            <EmptyState
                                icon={CheckCircle2}
                                title="Yaklaşan termin bulunmuyor"
                                description="Üzerinizdeki açık kayıtlarda vadesi yaklaşan veya gecikmiş bir termin yoktur."
                            />
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {upcomingDeadlines.map((d: any) => (
                                    <button
                                        key={d.id}
                                        type="button"
                                        onClick={() => d.href && router.push(d.href)}
                                        className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg text-left transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-semibold text-slate-800 truncate">{d.title}</div>
                                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                                <span className="tabular-nums font-medium">{d.code}</span>
                                                <span>•</span>
                                                <DateDisplay date={d.dueDate} />
                                            </div>
                                        </div>
                                        <span
                                            className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                                                d.daysLeft < 0
                                                    ? 'bg-red-50 text-red-700 border-red-200'
                                                    : d.daysLeft <= 7
                                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            }`}
                                        >
                                            {d.daysLeft < 0 ? `${Math.abs(d.daysLeft)} gün gecikti` : `${d.daysLeft} gün kaldı`}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Yıllık CPE ve İzin Durum Özeti */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <SectionHeader
                        title={`${workspace.trainingSummary.year} Yılı Eğitim ve İzin Özeti`}
                        subtitle="Yıllık CPE saatleri ve izin bakiyesi"
                        icon={ShieldAlert}
                    />
                    <div className="p-5 space-y-5">
                        <div>
                            <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="font-semibold text-slate-700">Yıllık CPE Eğitim İlerlemesi</span>
                                <span className="font-bold text-primary">
                                    {workspace.trainingSummary.cpeCompletedHours} / {workspace.trainingSummary.cpeTargetHours} saat (%{workspace.trainingSummary.cpeProgressPercent})
                                </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-primary rounded-full transition-all"
                                    style={{ width: `${workspace.trainingSummary.cpeProgressPercent}%` }}
                                />
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                                Planlanan ek eğitimler: {workspace.trainingSummary.cpePlannedHours} saat • Toplam sertifika: {workspace.trainingSummary.certificates.length}
                            </p>
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 text-center">
                                <div className="text-[11px] text-slate-500">Yıllık Hak</div>
                                <div className="text-lg font-bold text-slate-900 mt-0.5">{workspace.leaveSummary.entitledDays} gün</div>
                            </div>
                            <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200/70 text-center">
                                <div className="text-[11px] text-amber-800">Kullanılan</div>
                                <div className="text-lg font-bold text-amber-900 mt-0.5">{workspace.leaveSummary.usedDays} gün</div>
                            </div>
                            <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-200/70 text-center">
                                <div className="text-[11px] text-emerald-800">Kalan İzin</div>
                                <div className="text-lg font-bold text-emerald-900 mt-0.5">{workspace.leaveSummary.remainingDays} gün</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function ProfileTasksTab({ workspace }: { workspace: ProfileWorkspaceData }) {
    const router = useRouter();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const labels = MODULE_LABELS[workspace.module];

    const filteredTasks = useMemo(() => {
        const q = search.trim().toLocaleLowerCase('tr-TR');
        return workspace.moduleData.tasks.filter((t: any) => {
            if (statusFilter.length > 0 && !statusFilter.includes(t.status)) return false;
            if (!q) return true;
            return `${t.code || ''} ${t.title || ''} ${t.department || ''} ${t.status || ''} ${t.type || ''} ${t.myRole || ''}`
                .toLocaleLowerCase('tr-TR')
                .includes(q);
        });
    }, [workspace.moduleData.tasks, search, statusFilter]);

    const clearFilters = () => {
        setSearch('');
        setStatusFilter([]);
    };

    return (
        <div className="space-y-5">
            <PageToolbar
                searchPlaceholder="Kod, görev, birim veya durum ara..."
                searchValue={search}
                onSearchChange={setSearch}
                filters={
                    <DataFilterPanel
                        data={workspace.moduleData.tasks}
                        onClear={clearFilters}
                        fields={[
                            {
                                id: 'status',
                                label: 'Durum',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                            },
                        ]}
                    />
                }
            />

            <DataTable
                title={labels.tasksTitle}
                description={labels.tasksSubtitle}
                icon={Briefcase}
                data={filteredTasks}
                rowKey={(r: any) => r.id}
                emptyTitle="Üzerinize atanmış görev kaydı bulunmuyor."
                emptyDescription="Size atanmış yeni görevler burada listelenecektir."
                searchTerm={search}
                hasActiveFilters={Boolean(search.trim() || statusFilter.length > 0)}
                onClearFilters={clearFilters}
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'code', header: 'Kod', width: '120px', sortable: true, type: 'code' },
                    { key: 'title', header: 'Görev / Başlık', sortable: true, align: 'left', render: (r: any) => (
                        <div>
                            <div className="font-semibold text-slate-800 text-xs">{r.title}</div>
                            <div className="text-[11px] text-slate-500">{[r.type, r.department].filter(Boolean).join(' • ')}</div>
                        </div>
                    )},
                    { key: 'myRole', header: 'Rolüm', sortable: true, render: (r: any) => <span className="text-xs text-slate-700 font-medium">{r.myRole || '-'}</span> },
                    { key: 'riskLevel', header: 'Risk / Önem', sortable: true, render: (r: any) => <StatusBadge value={r.riskLevel || 'Orta'} type="risk" size="sm" /> },
                    { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                    { key: 'plannedEndDate', header: 'Tarih / Vade', sortable: true, render: (r: any) => r.plannedEndDate ? <DateDisplay date={r.plannedEndDate} /> : <span className="text-slate-400">-</span> },
                    {
                        key: 'go',
                        header: 'İşlemler',
                        align: 'right',
                        width: '90px',
                        render: (r: any) => (
                            <div className="flex justify-end">
                                <TableActions
                                    items={[
                                        {
                                            label: 'Kayda Git',
                                            icon: ExternalLink,
                                            onClick: () => r.href && router.push(r.href),
                                        },
                                    ]}
                                />
                            </div>
                        ),
                    },
                ]}
            />

            {/* Audit özel: Çalışma Kağıtlarım */}
            {workspace.module === 'audit' && (workspace.moduleData.workpapers?.length || 0) > 0 && (
                <DataTable
                    title="Hazırladığım ve Gözden Geçirdiğim Çalışma Kağıtları"
                    description="Üzerinde işlem yaptığınız son çalışma kağıtları"
                    icon={FileText}
                    data={workspace.moduleData.workpapers || []}
                    rowKey={(r: any) => r.id}
                    paginated
                    itemsPerPage={10}
                    columns={[
                        { key: 'auditCode', header: 'Denetim', width: '120px', sortable: true, type: 'code' },
                        { key: 'title', header: 'Çalışma Kağıdı', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-semibold text-slate-800">{r.title}</span> },
                        { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                        { key: 'updatedAt', header: 'Son Güncelleme', sortable: true, render: (r: any) => <DateDisplay date={r.updatedAt} /> },
                        {
                            key: 'go',
                            header: 'İşlemler',
                            align: 'right',
                            width: '90px',
                            render: (r: any) => (
                                <div className="flex justify-end">
                                    <TableActions
                                        items={[
                                            { label: 'Kayda Git', icon: ExternalLink, onClick: () => router.push(r.href) },
                                        ]}
                                    />
                                </div>
                            ),
                        },
                    ]}
                />
            )}
        </div>
    );
}

export function ProfileTrackingTab({ workspace }: { workspace: ProfileWorkspaceData }) {
    const router = useRouter();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [riskFilter, setRiskFilter] = useState<string[]>([]);
    const labels = MODULE_LABELS[workspace.module];

    const filteredFindings = useMemo(() => {
        const q = search.trim().toLocaleLowerCase('tr-TR');
        return workspace.moduleData.findings.filter((f: any) => {
            if (statusFilter.length > 0 && !statusFilter.includes(f.status)) return false;
            if (riskFilter.length > 0 && !riskFilter.includes(f.risk || 'Orta')) return false;
            if (!q) return true;
            return `${f.code || ''} ${f.title || ''} ${f.auditTitle || ''} ${f.department || ''} ${f.status || ''} ${f.risk || ''}`
                .toLocaleLowerCase('tr-TR')
                .includes(q);
        });
    }, [workspace.moduleData.findings, search, statusFilter, riskFilter]);

    const clearFilters = () => {
        setSearch('');
        setStatusFilter([]);
        setRiskFilter([]);
    };

    return (
        <div className="space-y-5">
            <PageToolbar
                searchPlaceholder="Kod, başlık, birim veya risk ara..."
                searchValue={search}
                onSearchChange={setSearch}
                filters={
                    <DataFilterPanel
                        data={workspace.moduleData.findings}
                        onClear={clearFilters}
                        fields={[
                            {
                                id: 'risk',
                                label: 'Risk Düzeyi',
                                accessor: (f: any) => f.risk || 'Orta',
                                value: riskFilter,
                                onChange: setRiskFilter,
                            },
                            {
                                id: 'status',
                                label: 'Durum',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                            },
                        ]}
                    />
                }
            />

            <DataTable
                title={labels.findingsTitle}
                description={labels.findingsSubtitle}
                icon={AlertTriangle}
                data={filteredFindings}
                rowKey={(r: any) => r.id}
                emptyTitle="Sorumluluğunuzda kayıt bulunmuyor."
                emptyDescription="Üzerinize atanan kayıtlar burada listelenecektir."
                searchTerm={search}
                hasActiveFilters={Boolean(search.trim() || statusFilter.length > 0 || riskFilter.length > 0)}
                onClearFilters={clearFilters}
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'code', header: 'Kod', width: '120px', sortable: true, type: 'code' },
                    { key: 'title', header: 'Başlık / Kapsam', sortable: true, align: 'left', render: (r: any) => (
                        <div>
                            <div className="font-semibold text-slate-800 text-xs">{r.title}</div>
                            <div className="text-[11px] text-slate-500">{[r.auditTitle, r.department].filter(Boolean).join(' • ')}</div>
                        </div>
                    )},
                    { key: 'risk', header: 'Risk Düzeyi', sortable: true, render: (r: any) => <StatusBadge value={r.risk || 'Orta'} type="risk" size="sm" /> },
                    { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                    { key: 'dueDate', header: 'Termin', sortable: true, render: (r: any) => r.dueDate ? <DateDisplay date={r.dueDate} /> : <span className="text-slate-400">-</span> },
                    {
                        key: 'go',
                        header: 'İşlemler',
                        align: 'right',
                        width: '90px',
                        render: (r: any) => (
                            <div className="flex justify-end">
                                <TableActions
                                    items={[
                                        { label: 'Kayda Git', icon: ExternalLink, onClick: () => r.href && router.push(r.href) },
                                    ]}
                                />
                            </div>
                        ),
                    },
                ]}
            />

            {workspace.module === 'audit' && (workspace.moduleData.actions?.length || 0) > 0 && (
                <DataTable
                    title="Aksiyon Planı Takiplerim"
                    description="Oluşturduğunuz veya takip sorumlusu olduğunuz bulgu aksiyonları"
                    icon={CheckCircle2}
                    data={workspace.moduleData.actions || []}
                    rowKey={(r: any) => r.id}
                    paginated
                    itemsPerPage={10}
                    columns={[
                        { key: 'parentCode', header: 'Bulgu', width: '120px', sortable: true, type: 'code' },
                        { key: 'title', header: 'Aksiyon Tanımı', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-medium text-slate-800">{r.title}</span> },
                        { key: 'risk', header: 'Risk', sortable: true, render: (r: any) => <StatusBadge value={r.risk} type="risk" size="sm" /> },
                        { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={r.status} size="sm" /> },
                        { key: 'dueDate', header: 'Termin', sortable: true, render: (r: any) => r.dueDate ? <DateDisplay date={r.dueDate} /> : <span className="text-slate-400">-</span> },
                    ]}
                />
            )}
        </div>
    );
}
