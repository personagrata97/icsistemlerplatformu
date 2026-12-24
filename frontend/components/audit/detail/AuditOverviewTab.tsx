'use client';

import { ONAY_BEKLEYEN, SONUCLANMIS } from '@/lib/finding-status';
import React, { useState, useEffect } from 'react';
import { FileText, AlertCircle, Clock, Users, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { auditApi } from '@/lib/audit-api';
import ActionLink from '@/components/ui/ActionLink';
import SectionHeader from '@/components/ui/SectionHeader';
import AuditGanttChart from '../AuditGanttChart';
import { RISK_PALETTE } from '@/lib/risk-colors';


interface AuditOverviewTabProps {
    auditData: any;
    findings: any[];
}

const AuditOverviewTab: React.FC<AuditOverviewTabProps> = ({
    auditData,
    findings,
}) => {
    const router = useRouter();
    // Timesheet Özeti
    const [timesheetSummary, setTimesheetSummary] = useState<any>(null);

    useEffect(() => {
        if (auditData?.id) {
            auditApi.getAuditTimesheetSummary(auditData.id)
                .then(data => setTimesheetSummary(data))
                .catch(() => setTimesheetSummary(null));
        }
    }, [auditData?.id]);

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Risk Dağılımı */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <SectionHeader title="Bulguların Risk Dağılımı" icon={AlertCircle} />
                    <div className="p-5">
                        <div className="grid grid-cols-4 gap-3">
                            {(['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const).map((level) => {
                                const palette = RISK_PALETTE[level];
                                const count = findings.filter(f => f.riskLevel === level).length;
                                return (
                                    <div key={level} className={`${palette.cardLight} border p-3 rounded-lg text-center`}>
                                        <div className={`text-xl font-bold ${palette.text} tabular-nums`}>{count}</div>
                                        <div className={`text-xs ${palette.text} mt-0.5 font-medium`}>{level}</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Bulgu Durumları */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <SectionHeader title="Bulgu Durumları" icon={FileText} />
                    <div className="p-5">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="bg-slate-50 p-3 rounded-lg text-center border">
                                <div className="text-xl font-bold text-slate-800 tabular-nums">{findings.length}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Toplam</div>
                            </div>
                            <div className="bg-blue-50 p-3 rounded-lg text-center border border-blue-100">
                                <div className="text-xl font-bold text-blue-600 tabular-nums">{findings.filter(f => ONAY_BEKLEYEN.includes(f.status)).length}</div>
                                <div className="text-xs text-blue-600 mt-0.5">Onay Bekleyen</div>
                            </div>
                            <div className="bg-emerald-50 p-3 rounded-lg text-center border border-emerald-100">
                                <div className="text-xl font-bold text-emerald-600 tabular-nums">{findings.filter(f => SONUCLANMIS.includes(f.status)).length}</div>
                                <div className="text-xs text-emerald-600 mt-0.5">Sonuçlanan</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Zaman Bütçesi / Efor Özeti */}
            {timesheetSummary && timesheetSummary.totalHours > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <SectionHeader
                        title="Efor Takibi"
                        icon={Clock}
                        rightContent={
                            <ActionLink onClick={() => router.push('/audit/staff')} className="text-xs">
                                Tümünü Gör
                            </ActionLink>
                        }
                    />
                    <div className="p-5">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                            <div className="bg-primary/5 border border-primary/20 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-primary tabular-nums">{timesheetSummary.totalHours}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Toplam Saat</div>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-slate-700 tabular-nums">{timesheetSummary.entryCount}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Kayıt Sayısı</div>
                            </div>
                            <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-blue-600 tabular-nums">{timesheetSummary.byPerson?.length || 0}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Kişi</div>
                            </div>
                            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-emerald-600 tabular-nums">{timesheetSummary.byActivity?.length || 0}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Aktivite Türü</div>
                            </div>
                        </div>

                        {/* Kişi Bazlı Dağılım */}
                        {timesheetSummary.byPerson?.length > 0 && (
                            <div className="space-y-2">
                                <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                                    <Users size={14} /> Kişi Bazlı Dağılım
                                </h4>
                                <div className="flex flex-wrap gap-2">
                                    {timesheetSummary.byPerson.map((p: any, idx: number) => (
                                        <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                                            <span className="font-medium">{p.name}</span>
                                            <span className="text-primary font-bold tabular-nums">{p.hours}s</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Kalite Güvence ve İyileştirme Programı */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <SectionHeader
                    title="Kalite Güvence Değerlendirmesi"
                    subtitle="Bu denetim görevinin kalite metrikleri durumu"
                    icon={ShieldCheck}
                    rightContent={
                        <div className="flex items-center gap-3">
                            <span className="text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary font-semibold">
                                {auditData.qualityScore ? `%${auditData.qualityScore}` : 'Değerlendirilmedi'}
                            </span>
                            <ActionLink
                                onClick={() => router.push(`/audit/quality?auditId=${auditData.id}`)}
                                variant="primary"
                            >
                                Değerlendirmeye Git
                            </ActionLink>
                        </div>
                    }
                    className="!border-b-0"
                />
            </div>

            {/* Gantt Chart (Takvim) */}
            <AuditGanttChart auditData={auditData} />
        </div>
    );
};

export default AuditOverviewTab;

