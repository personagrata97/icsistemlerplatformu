import React, { useState } from 'react';
import { Target, Activity, ShieldAlert, Map, List, FileText, Download, Send, Calendar } from 'lucide-react';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import SectionHeader from '@/components/ui/SectionHeader';
import Button from '@/components/ui/Button';
import {
    exportAssignmentLetterPDF,
    exportOpeningScopeLetterPDF,
    formatAuditorsWithTitles,
} from '@/lib/audit-official-letters';
import { getAuditCode } from '@/lib/audit-utils';
import { formatDate } from '@/lib/format-utils';

interface AuditPlanningTabProps {
    auditData: any;
    staffList?: any[];
    isUnit?: boolean;
    onOpenOfficialLetter?: (type: 'ASSIGNMENT_LETTER' | 'OPENING_SCOPE_LETTER') => void;
}

export default function AuditPlanningTab({
    auditData,
    staffList = [],
    isUnit = false,
    onOpenOfficialLetter,
}: AuditPlanningTabProps) {
    const [generating, setGenerating] = useState<'ASSIGNMENT' | 'OPENING_SCOPE' | null>(null);

    if (!auditData) return null;

    const handleDownloadPdf = async (kind: 'ASSIGNMENT' | 'OPENING_SCOPE') => {
        setGenerating(kind);
        try {
            if (kind === 'ASSIGNMENT') {
                await exportAssignmentLetterPDF(auditData, staffList);
            } else {
                await exportOpeningScopeLetterPDF(auditData, staffList);
            }
        } finally {
            setGenerating(null);
        }
    };

    const auditorsSummary = formatAuditorsWithTitles(auditData, staffList);

    return (
        <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="Risk Seviyesi"
                    value={<StatusBadge value={auditData.riskLevel || 'Belirtilmemiş'} type="risk" size="md" className="mt-1" />}
                    icon={Activity}
                    color="orange"
                    infoTooltip="Bu denetim görevinin genel risk ağırlığını belirtir. Risk bazlı denetim planlamasında önceliklendirme için kullanılır."
                />
                <StatCard
                    title="Denetlenen Birim"
                    value={auditData.department || auditData.AuditableUnit?.name || 'Birim Seçilmedi'}
                    icon={Map}
                    tone="planned"
                    valueClassName="text-base font-bold text-gray-800 tracking-tight line-clamp-1"
                    infoTooltip="Denetimin gerçekleştirileceği ana departman veya denetim evreni kaydıdır."
                />
                <StatCard
                    title="Denetim Türü"
                    value={<StatusBadge value={auditData.type || 'Süreç Denetimi'} type="plan-type" size="md" className="mt-1" />}
                    icon={Target}
                    tone="info"
                    infoTooltip="Süreç, Şube, Birim, BT veya Uyum denetimi gibi görevin ana kategorisini belirler."
                />
                <StatCard
                    title="Denetim Dönemi"
                    value={auditData.period || `${formatDate(auditData.plannedStartDate || auditData.startDate)} - ${formatDate(auditData.plannedEndDate || auditData.endDate)}`}
                    icon={Calendar}
                    tone="success"
                    valueClassName="text-sm font-bold text-gray-800 tracking-tight tabular-nums"
                    infoTooltip="İnceleme kapsamına giren işlem dönemi (Denetim Başlangıç/Bitiş tarihinden ayrıdır)."
                />
            </div>

            {/* Resmi Denetim Başlangıç Belgeleri (Teftiş Kurulu Standart Yazışmaları) */}
            {!isUnit && (
                <div className="rounded-2xl border border-emerald-200/80 shadow-sm overflow-hidden bg-gradient-to-r from-emerald-50/50 via-white to-white">
                    <SectionHeader
                        title="Resmi Görevlendirme ve Başlangıç Belgeleri"
                        icon={FileText}
                    />
                    <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1 text-xs text-slate-600">
                            <p className="font-semibold text-slate-800 text-sm">
                                Denetim No: <span className="text-primary font-bold">{getAuditCode(auditData)}</span>
                                <span className="mx-2 text-slate-300">|</span>
                                Görevli Müfettişler: <span className="font-medium text-slate-700">{auditorsSummary}</span>
                            </p>
                            <p>
                                Teftiş Kurulu Müdürlüğü Politikası ve İç Denetim Metodolojisi Prosedürü uyarınca <strong>Denetim Görevlendirme Yazısı</strong> (müfettişlere) ve <strong>Denetim Başlangıç ve Kapsam Mektubu</strong> (denetlenen birime) kurumsal antetli PDF olarak tek tıkla üretilir.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={generating === 'ASSIGNMENT'}
                                leftIcon={<Download size={14} />}
                                onClick={() => handleDownloadPdf('ASSIGNMENT')}
                            >
                                Görevlendirme Yazısı (PDF)
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                isLoading={generating === 'OPENING_SCOPE'}
                                leftIcon={<Download size={14} />}
                                onClick={() => handleDownloadPdf('OPENING_SCOPE')}
                            >
                                Başlangıç & Kapsam Mektubu (PDF)
                            </Button>
                            {onOpenOfficialLetter && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Send size={14} />}
                                    onClick={() => onOpenOfficialLetter('OPENING_SCOPE_LETTER')}
                                >
                                    İletişimden İlet
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <SectionHeader title="Denetim Amacı" icon={Target} />
                <div className="p-5">
                    <div className="text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border border-gray-100 whitespace-pre-wrap min-h-[72px]">
                        {auditData.objective || <span className="text-gray-400 italic">Lütfen denetim amaç ve hedeflerini belirtiniz.</span>}
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <SectionHeader title="Denetim Kapsamı" icon={List} />
                <div className="p-5">
                    <div className="text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border border-gray-100 whitespace-pre-wrap min-h-[72px]">
                        {auditData.scope || <span className="text-gray-400 italic">Denetim kapsamını ve sınırlarını tanımlayınız.</span>}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <SectionHeader title="Metodoloji" icon={Activity} />
                    <div className="p-5">
                        <div className="text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border border-gray-100 whitespace-pre-wrap min-h-[72px]">
                            {auditData.methodology || <span className="text-gray-400 italic">Denetim yöntemini belirtiniz (risk bazlı, süreç bazlı vb.)</span>}
                        </div>
                    </div>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <SectionHeader title="Denetim Kriterleri" icon={ShieldAlert} />
                    <div className="p-5">
                        <div className="text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border border-gray-100 whitespace-pre-wrap min-h-[72px]">
                            {auditData.criteria || <span className="text-gray-400 italic">Referans aldığınız mevzuat ve standartları belirtiniz</span>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
