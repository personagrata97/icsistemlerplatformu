'use client';

import React, { useState } from 'react';
import { Shield, ChevronDown, ChevronRight, ArrowRightCircle, AlertTriangle, CheckCircle2, FileWarning } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import DataTable, { Column } from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface SignalItem {
    id: string;
    sourceType: 'CONTROL_DEFICIENCY' | 'RISK_ALERT' | 'SANCTION_MATCH' | 'MASAK_STR';
    source: string;
    code: string;
    title: string;
    severity: string;
    status: string;
    department: string;
    date?: string;
    dueDate?: string;
}

interface ThreeLinesSignalsPanelProps {
    combinedAssurance: any;
    onImported?: () => void;
}

export default function ThreeLinesSignalsPanel({ combinedAssurance, onImported }: ThreeLinesSignalsPanelProps) {
    const { showToast } = useToast();
    const [expanded, setExpanded] = useState(false);
    const [activePillar, setActivePillar] = useState<'control' | 'risk' | 'compliance'>('control');
    const [importTarget, setImportTarget] = useState<SignalItem | null>(null);
    const [audits, setAudits] = useState<any[]>([]);
    const [selectedAuditId, setSelectedAuditId] = useState('');
    const [importing, setImporting] = useState(false);

    if (!combinedAssurance) return null;

    const controlSignals: SignalItem[] = combinedAssurance.controlSignals || [];
    const riskSignals: SignalItem[] = combinedAssurance.riskSignals || [];
    const complianceSignals: SignalItem[] = combinedAssurance.complianceSignals || [];

    const openImportModal = async (sig: SignalItem) => {
        setImportTarget(sig);
        setSelectedAuditId('');
        try {
            const res = await auditApi.getAudits({ page: 1, pageSize: 100 });
            const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
            const openAudits = list.filter((a: any) => !['Tamamlandı', 'Raporlandı', 'İptal', 'İptal Edildi', 'Kapalı'].includes(a.status));
            setAudits(openAudits);
            if (openAudits.length > 0) setSelectedAuditId(openAudits[0].id);
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Aktif denetimler yüklenemedi.'), 'error');
        }
    };

    const handleConfirmImport = async () => {
        if (!importTarget || !selectedAuditId) return;
        setImporting(true);
        try {
            const res = await auditApi.importCombinedSignalToAudit({
                sourceType: importTarget.sourceType,
                sourceId: importTarget.id,
                targetAuditId: selectedAuditId,
            });
            showToast(`2. Hat sinyali "${res?.auditCode || selectedAuditId}" denetimine taslak bulgu olarak aktarıldı.`, 'success');
            setImportTarget(null);
            onImported?.();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Sinyal denetime aktarılamadı.'), 'error');
        } finally {
            setImporting(false);
        }
    };

    const activeData = activePillar === 'control' ? controlSignals : activePillar === 'risk' ? riskSignals : complianceSignals;

    const columns: Column<SignalItem>[] = [
        {
            key: 'code',
            header: 'Referans',
            sortable: true,
            render: (row) => <CodeBadge code={row.code} size="sm" />,
        },
        {
            key: 'title',
            header: 'Sinyal / Tespit Başlığı',
            sortable: true,
            render: (row) => (
                <div className="max-w-md">
                    <div className="font-semibold text-slate-800 text-xs">{row.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{row.source} • {row.department}</div>
                </div>
            ),
        },
        {
            key: 'severity',
            header: 'Önem / Risk',
            sortable: true,
            align: 'center',
            render: (row) => <StatusBadge value={row.severity} type="risk" size="sm" />,
        },
        {
            key: 'status',
            header: 'Durum',
            sortable: true,
            align: 'center',
            render: (row) => <StatusBadge value={row.status} type="status" size="sm" />,
        },
        {
            key: 'date',
            header: 'Tarih',
            sortable: true,
            render: (row) => (row.date ? <DateDisplay value={row.date} className="text-xs text-slate-600" /> : <span className="text-xs text-slate-400">-</span>),
        },
        {
            key: 'actions',
            header: '3. Hat Aksiyonu',
            align: 'right',
            render: (row) => (
                <Button
                    yetki="AUDIT:CREATE"
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={<ArrowRightCircle size={14} />}
                    onClick={() => openImportModal(row)}
                >
                    Bulgu Taslağına Al
                </Button>
            ),
        },
    ];

    return (
        <div className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 cursor-pointer hover:bg-slate-100/70 transition-colors"
                onClick={() => setExpanded((prev) => !prev)}
            >
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
                        <Shield size={16} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-800">
                                Birleşik Güvence - 2. Hat Risk, Kontrol & Uyum Sinyalleri
                            </span>
                            <Badge variant="success" size="sm">
                                Salt-Okunur • IIA 2024 Standart 9.5
                            </Badge>
                        </div>
                        <p className="text-xs text-slate-500">
                            İç Kontrol, Risk Yönetimi ve Uyum Birimindeki açık kritik/gecikmiş sinyallerden tek tıkla denetim bulgusu taslağı oluşturabilirsiniz
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning" size="md">
                        İç Kontrol: {combinedAssurance.summary?.openCriticalHighControlDeficiencies ?? controlSignals.length}
                    </Badge>
                    <Badge variant="danger" size="md">
                        Risk Eşiği: {combinedAssurance.summary?.openRedYellowRiskAlerts ?? riskSignals.length}
                    </Badge>
                    <Badge variant="info" size="md">
                        Uyum / MASAK: {combinedAssurance.summary?.openComplianceSignals ?? complianceSignals.length}
                    </Badge>
                    {expanded ? <ChevronDown size={16} className="text-slate-500" /> : <ChevronRight size={16} className="text-slate-500" />}
                </div>
            </div>

            {expanded && (
                <div className="p-4 border-t border-slate-200 space-y-4 bg-white">
                    <SegmentedTabs
                        activeTab={activePillar}
                        onChange={(id) => setActivePillar(id as 'control' | 'risk' | 'compliance')}
                        tabs={[
                            { id: 'control', label: 'İç Kontrol Eksiklikleri', icon: FileWarning, count: controlSignals.length },
                            { id: 'risk', label: 'Risk Eşik Uyarıları', icon: AlertTriangle, count: riskSignals.length },
                            { id: 'compliance', label: 'Uyum / Yaptırım / MASAK', icon: CheckCircle2, count: complianceSignals.length },
                        ]}
                    />

                    <DataTable
                        data={activeData}
                        columns={columns}
                        rowKey="id"
                        paginated
                        itemsPerPage={5}
                        striped
                        emptyIcon={Shield}
                        emptyTitle="Açık 2. Hat Sinyali Yok"
                        emptyDescription="Seçili 2. hat biriminde aktif kritik/yüksek veya gecikmiş bir sinyal bulunmuyor."
                    />
                </div>
            )}

            <Modal
                isOpen={!!importTarget}
                onClose={() => setImportTarget(null)}
                title="2. Hat Sinyalini Denetim Bulgusu Taslağına Aktar"
                size="md"
                footer={
                    <ModalFooter
                        onCancel={() => setImportTarget(null)}
                        submitText="Taslak Bulgu Oluştur"
                        onSubmit={handleConfirmImport}
                        disabled={!selectedAuditId || importing}
                        loading={importing}
                    />
                }
            >
                {importTarget && (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                            <div className="flex items-center gap-2">
                                <CodeBadge code={importTarget.code} size="sm" />
                                <StatusBadge value={importTarget.severity} type="risk" size="sm" />
                            </div>
                            <div className="font-semibold text-sm text-slate-800 mt-1">{importTarget.title}</div>
                            <div className="text-xs text-slate-500">{importTarget.source} • {importTarget.department}</div>
                        </div>

                        <CustomSelect
                            label="Hedef Aktif Denetim"
                            value={selectedAuditId}
                            onChange={(val) => setSelectedAuditId(String(val))}
                            placeholder="Denetim seçiniz..."
                            options={audits.map((a) => ({
                                value: a.id,
                                label: `${(a.auditCode || a.code) ? `[${a.auditCode || a.code}] ` : ''}${a.title} (${a.status})`,
                            }))}
                            showSearch
                        />
                    </div>
                )}
            </Modal>
        </div>
    );
}
