'use client';

import { AKSIYON_DURUMU } from '@/lib/finding-status';
import { SONUCLANMIS } from '@/lib/finding-status';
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
import DashboardWidget from '@/components/ui/DashboardWidget';
import DashboardListItem from '@/components/ui/DashboardListItem';
import Badge from '@/components/ui/Badge';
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
        queueApprovalLabel: 'Onay Bekleyenler',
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
    const labels = MODULE_LABELS[workspace.module];
    const { kpis, queue, tasks, findings } = workspace.moduleData;

    const upcomingDeadlines = useMemo(() => {
        const now = new Date();
        return findings
            .filter((f) => f.dueDate && ![...SONUCLANMIS, 'Kapalı', 'Kapatıldı', 'İptal'].includes(f.status))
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

            {/* Kişisel Çalışma ve Onay Kuyruğu (Merkezi DashboardWidget & DashboardListItem) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <DashboardWidget
                    title={labels.queueAssignedLabel}
                    subtitle={`${tasks.length} aktif kayıt`}
                    icon={Briefcase}
                    color="blue"
                >
                    {tasks.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                            <EmptyState
                                variant="minimal"
                                icon={Briefcase}
                                title="Aktif Görev Yok"
                                description="Üzerinize atanmış aktif görev bulunmuyor."
                            />
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                            {tasks.slice(0, 6).map((item: any) => (
                                <DashboardListItem
                                    key={item.id}
                                    href={item.href}
                                    title={item.title}
                                    subtitle={item.code}
                                    status={item.status}
                                />
                            ))}
                        </div>
                    )}
                </DashboardWidget>

                <DashboardWidget
                    title={labels.queueRevisionLabel}
                    subtitle={`${queue.revisions.length} revizyon kaydı`}
                    icon={AlertTriangle}
                    color="rose"
                >
                    {queue.revisions.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                            <EmptyState
                                variant="minimal"
                                icon={CheckCircle2}
                                title="Revizyon Bekleyen Yok"
                                description="Revizyon bekleyen kaydınız bulunmuyor."
                            />
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                            {queue.revisions.slice(0, 6).map((rev: any) => (
                                <DashboardListItem
                                    key={rev.id}
                                    href={rev.href}
                                    title={`${rev.type}: ${rev.title}`}
                                    subtitle={rev.note}
                                    rightContent={<Badge variant="danger" size="sm">Revizyon</Badge>}
                                />
                            ))}
                        </div>
                    )}
                </DashboardWidget>

                <DashboardWidget
                    title={labels.queueApprovalLabel}
                    subtitle={`${queue.approvals.length} onay kaydı`}
                    icon={Clock}
                    color="amber"
                >
                    {queue.approvals.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                            <EmptyState
                                variant="minimal"
                                icon={CheckCircle2}
                                title="Onay Bekleyen Yok"
                                description="Onayınızı bekleyen kayıt bulunmuyor."
                            />
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                            {queue.approvals.slice(0, 6).map((app: any) => (
                                <DashboardListItem
                                    key={app.id}
                                    href={app.href}
                                    title={`${app.type}: ${app.title}`}
                                    subtitle={app.status}
                                    rightContent={app.risk ? <StatusBadge value={app.risk} type="risk" size="sm" /> : undefined}
                                />
                            ))}
                        </div>
                    )}
                </DashboardWidget>
            </div>

            {/* Alt Satır: Yaklaşan Terminler + Yıllık Eğitim/İzin Özet Bandı */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <DashboardWidget
                    title="Yaklaşan ve Geciken Terminler"
                    subtitle="Açık kayıtların vade takibi"
                    icon={Clock}
                    color="amber"
                >
                    {upcomingDeadlines.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center py-6 bg-gray-50/30 rounded-lg border border-dashed border-gray-200">
                            <EmptyState
                                variant="minimal"
                                icon={CheckCircle2}
                                title="Yaklaşan termin bulunmuyor"
                                description="Üzerinizdeki açık kayıtlarda vadesi yaklaşan veya gecikmiş bir termin yoktur."
                            />
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {upcomingDeadlines.map((d: any) => (
                                <DashboardListItem
                                    key={d.id}
                                    href={d.href}
                                    title={d.title}
                                    subtitle={
                                        <span className="inline-flex items-center gap-1.5">
                                            <span className="tabular-nums font-medium">{d.code}</span>
                                            <span>•</span>
                                            <DateDisplay date={d.dueDate} />
                                        </span>
                                    }
                                    rightContent={
                                        <Badge
                                            variant={d.daysLeft < 0 ? 'danger' : d.daysLeft <= 7 ? 'warning' : 'success'}
                                            size="md"
                                        >
                                            {d.daysLeft < 0 ? `${Math.abs(d.daysLeft)} gün gecikti` : `${d.daysLeft} gün kaldı`}
                                        </Badge>
                                    }
                                />
                            ))}
                        </div>
                    )}
                </DashboardWidget>

                <DashboardWidget
                    title={`${workspace.trainingSummary.year} Yılı Eğitim ve İzin Özeti`}
                    subtitle={
                        workspace.module === 'audit'
                            ? 'Yıllık CPE saatleri ve izin bakiyesi'
                            : workspace.module === 'sanction'
                              ? 'Uyum eğitimleri ve izin bakiyesi'
                              : 'Tamamlanan eğitim saatleri ve izin bakiyesi'
                    }
                    icon={ShieldAlert}
                    color="emerald"
                >
                    <div className="space-y-5">
                        <div>
                            <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="font-semibold text-slate-700">
                                    {workspace.module === 'audit'
                                        ? 'Yıllık CPE Eğitim İlerlemesi'
                                        : workspace.module === 'sanction'
                                          ? 'Yıllık Uyum & MASAK Eğitimi'
                                          : 'Yıllık Mesleki Eğitim Toplamı'}
                                </span>
                                <span className="font-bold text-primary">
                                    {workspace.module === 'audit'
                                        ? `${workspace.trainingSummary.cpeCompletedHours} / ${workspace.trainingSummary.cpeTargetHours} saat (%${workspace.trainingSummary.cpeProgressPercent})`
                                        : `${workspace.trainingSummary.cpeCompletedHours} saat`}
                                </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-primary rounded-full transition-all"
                                    style={{
                                        width: `${
                                            workspace.module === 'audit'
                                                ? workspace.trainingSummary.cpeProgressPercent
                                                : Math.min(100, workspace.trainingSummary.cpeCompletedHours > 0 ? 100 : 0)
                                        }%`,
                                    }}
                                />
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                                Planlanan ek eğitimler: {workspace.trainingSummary.cpePlannedHours} saat • Toplam sertifika: {workspace.trainingSummary.certificates.length}
                            </p>
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 text-center">
                                <div className="text-[11px] text-slate-500">Yıllık Hak</div>
                                <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{workspace.leaveSummary.entitledDays} gün</div>
                            </div>
                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 text-center">
                                <div className="text-[11px] text-slate-500">Kullanılan</div>
                                <div className="text-lg font-bold text-amber-600 mt-0.5 tabular-nums">{workspace.leaveSummary.usedDays} gün</div>
                            </div>
                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 text-center">
                                <div className="text-[11px] text-slate-500">Kalan İzin</div>
                                <div className="text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">{workspace.leaveSummary.remainingDays} gün</div>
                            </div>
                        </div>
                    </div>
                </DashboardWidget>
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
                    title="Takip Ettiğim Aksiyonlar"
                    description="Bulgularınız için birimlerin bildirdiği, henüz tamamlanmamış aksiyonlar"
                    icon={CheckCircle2}
                    data={workspace.moduleData.actions || []}
                    rowKey={(r: any) => r.id}
                    paginated
                    itemsPerPage={10}
                    columns={[
                        { key: 'parentCode', header: 'Bulgu', width: '120px', sortable: true, type: 'code' },
                        { key: 'title', header: 'Aksiyon Tanımı', sortable: true, align: 'left', render: (r: any) => <span className="text-xs font-medium text-slate-800">{r.title}</span> },
                        { key: 'risk', header: 'Risk', sortable: true, render: (r: any) => <StatusBadge value={r.risk} type="risk" size="sm" /> },
                        { key: 'status', header: 'Durum', sortable: true, render: (r: any) => <StatusBadge value={AKSIYON_DURUMU[r.status] ?? r.status} size="sm" /> },
                        { key: 'dueDate', header: 'Termin', sortable: true, render: (r: any) => r.dueDate ? <DateDisplay date={r.dueDate} /> : <span className="text-slate-400">-</span> },
                    ]}
                />
            )}
        </div>
    );
}
