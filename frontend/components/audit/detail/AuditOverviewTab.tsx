'use client';

import React, { useState, useEffect } from 'react';
import { FileText, AlertCircle, Clock, Users, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { auditApi } from '@/lib/audit-api';
import Button from '@/components/ui/Button';
import ActionLink from '@/components/ui/ActionLink';
import SectionHeader from '@/components/ui/SectionHeader';
import AuditGanttChart from '../AuditGanttChart';
import { RISK_PALETTE } from '@/lib/risk-colors';

import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

interface AuditOverviewTabProps {
    auditData: any;
    findings: any[];
    progress: number;
}

const AuditOverviewTab: React.FC<AuditOverviewTabProps> = ({
    auditData,
    findings,
    progress
}) => {
    const router = useRouter();
    const { hasRole } = useAuth();
    const isInspector = hasRole('AUDIT_INSPECTOR');
    const isSupervisor = hasRole('AUDIT_SUPERVISOR');
    const isManager = hasRole('AUDIT_ADMIN') || hasRole('ADMIN');
    const isAuditor = isInspector || isSupervisor || isManager;
    const isUnit = checkRole(hasRole, ROLES.UNIT);
    const canSeeQuality = !isUnit || isAuditor;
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
            {/* Denetim Görev Detayları */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <SectionHeader title="Denetim Detayları" icon={FileText} />
                <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <h4 className="text-xs font-semibold text-slate-600 mb-1.5">Denetim Amacı</h4>
                        <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100 min-h-[56px]">
                            {auditData.objective || <span className="text-gray-400 italic">Lütfen denetim amaç ve hedeflerini belirtiniz.</span>}
                        </p>
                    </div>
                    <div>
                        <h4 className="text-xs font-semibold text-slate-600 mb-1.5">Denetim Kapsamı</h4>
                        <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100 min-h-[56px]">
                            {auditData.scope || <span className="text-gray-400 italic">Denetim kapsamını ve sınırlarını tanımlayınız.</span>}
                        </p>
                    </div>
                    <div>
                        <h4 className="text-xs font-semibold text-slate-600 mb-1.5">Yöntem</h4>
                        <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100 min-h-[56px]">
                            {auditData.methodology || <span className="text-gray-400 italic">Denetim yöntemini belirtiniz (risk bazlı, süreç bazlı vb.)</span>}
                        </p>
                    </div>
                    <div>
                        <h4 className="text-xs font-semibold text-slate-600 mb-1.5">Kriterler</h4>
                        <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-100 min-h-[56px]">
                            {auditData.criteria || <span className="text-gray-400 italic">Referans aldığınız mevzuat ve standartları belirtiniz</span>}
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Risk Dağılımı */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <SectionHeader title="Risk Dağılımı" icon={AlertCircle} />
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
                        {findings.filter(f => f.riskLevel === 'Kritik' || f.riskLevel === 'Yüksek').length > 0 && (
                            <div className="mt-4 p-3 bg-red-50 rounded-lg border border-red-200 text-xs text-red-700">
                                <strong>{findings.filter(f => f.riskLevel === 'Kritik' || f.riskLevel === 'Yüksek').length}</strong> adet yüksek öncelikli bulgu yönetim dikkatine sunulmalıdır.
                            </div>
                        )}
                    </div>
                </div>

                {/* Bulgu Durumları */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <SectionHeader title="Bulgu Durumları" icon={FileText} />
                    <div className="p-5">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="bg-gray-50 p-3 rounded-lg text-center border">
                                <div className="text-xl font-bold text-gray-800 tabular-nums">{findings.length}</div>
                                <div className="text-xs text-gray-500 mt-0.5">Toplam</div>
                            </div>
                            <div className="bg-blue-50 p-3 rounded-lg text-center border border-blue-100">
                                <div className="text-xl font-bold text-blue-600 tabular-nums">{findings.filter(f => f.status === 'Onay Bekliyor').length}</div>
                                <div className="text-xs text-blue-600 mt-0.5">Onay Bekliyor</div>
                            </div>
                            <div className="bg-green-50 p-3 rounded-lg text-center border border-green-100">
                                <div className="text-xl font-bold text-green-600 tabular-nums">{findings.filter(f => f.status === 'Tamamlandı').length}</div>
                                <div className="text-xs text-green-600 mt-0.5">Tamamlandı</div>
                            </div>
                        </div>
                        <div className="mt-4">
                            <div className="flex justify-between mb-1.5">
                                <span className="text-xs font-medium text-gray-600">İlerleme</span>
                                <span className="text-xs font-semibold text-primary tabular-nums">%{progress}</span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-2.5">
                                <div className="bg-primary h-2.5 rounded-full transition-all" style={{ width: `${progress}%` }}></div>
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
                                Tüm Eforları Gör
                            </ActionLink>
                        }
                    />
                    <div className="p-5">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                            <div className="bg-primary/5 border border-primary/20 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-primary tabular-nums">{timesheetSummary.totalHours}</div>
                                <div className="text-xs text-gray-500 mt-0.5">Toplam Saat</div>
                            </div>
                            <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-gray-700 tabular-nums">{timesheetSummary.entryCount}</div>
                                <div className="text-xs text-gray-500 mt-0.5">Kayıt Sayısı</div>
                            </div>
                            <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-blue-600 tabular-nums">{timesheetSummary.byPerson?.length || 0}</div>
                                <div className="text-xs text-gray-500 mt-0.5">Kişi</div>
                            </div>
                            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg text-center">
                                <div className="text-xl font-bold text-emerald-600 tabular-nums">{timesheetSummary.byActivity?.length || 0}</div>
                                <div className="text-xs text-gray-500 mt-0.5">Aktivite Türü</div>
                            </div>
                        </div>

                        {/* Kişi Bazlı Dağılım */}
                        {timesheetSummary.byPerson?.length > 0 && (
                            <div className="space-y-2">
                                <h4 className="text-xs font-semibold text-gray-600 flex items-center gap-1">
                                    <Users size={14} /> Kişi Bazlı Dağılım
                                </h4>
                                <div className="flex flex-wrap gap-2">
                                    {timesheetSummary.byPerson.map((p: any, idx: number) => (
                                        <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-gray-50 border border-gray-200 rounded text-xs text-gray-700">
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
            {canSeeQuality && (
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
            )}

            {/* Gantt Chart (Takvim) */}
            <AuditGanttChart auditData={auditData} />
        </div>
    );
};

export default AuditOverviewTab;

