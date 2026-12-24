'use client';

import { ONAY_BEKLEYEN, SONUCLANMIS } from '@/lib/finding-status';
import React from 'react';
import { FileText, AlertCircle } from 'lucide-react';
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

            <AuditGanttChart auditData={auditData} />
        </div>
    );
};

export default AuditOverviewTab;

