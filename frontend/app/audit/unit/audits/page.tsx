'use client';
import RequireRole from '@/components/auth/RequireRole';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import CustomSelect from '@/components/ui/CustomSelect';
import PageToolbar from '@/components/ui/PageToolbar';
import LoadingState from '@/components/ui/LoadingState';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import { Download, Eye, ArrowRight } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { formatDate, getAuditCode } from '@/lib/audit-utils';
import { auditApi, Audit } from '@/lib/audit-api';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';

function UnitAuditsPageContent() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const linkedAuditId = searchParams.get('id');

    const [loading, setLoading] = useState(true);
    const [audits, setAudits] = useState<Audit[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedAudit, setSelectedAudit] = useState<any | null>(null);

    const loadAudits = async (showSpinner = true) => {
        try {
            if (showSpinner) setLoading(true);
            const res = await auditApi.getAudits();
            const list = res?.items || (Array.isArray(res) ? res : []);
            setAudits(list);
        } catch (err) {
            console.error('Birim denetimleri yüklenirken hata:', err);
            showToast(getUserErrorMessage(err, 'Denetim listesi yüklenirken bir hata oluştu.'), 'error');
            setAudits([]);
        } finally {
            if (showSpinner) setLoading(false);
        }
    };

    useEffect(() => {
        loadAudits();
    }, []);

    useEffect(() => {
        if (linkedAuditId && audits.length > 0) {
            const found = audits.find(a => String(a.id) === linkedAuditId || a.code === linkedAuditId || (a as any).auditCode === linkedAuditId);
            if (found) {
                setSelectedAudit(found);
            }
        }
    }, [linkedAuditId, audits]);

    const filteredAudits = audits.filter((a: any) => {
        const code = a.code || a.auditCode || '';
        const title = a.title || '';
        const matchesSearch =
            title.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR')) ||
            code.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
        const matchesStatus = statusFilter.length === 0 || statusFilter.includes(a.status);
        return matchesSearch && matchesStatus;
    });

    const handleDownloadSummaryPdf = (audit: any) => {
        const code = getAuditCode(audit, 'DEN');
        const notifiedFindings = Array.isArray(audit.findings) ? audit.findings : [];
        const rows = notifiedFindings.length > 0
            ? notifiedFindings.map((f: any) => ({
                'Bulgu Kodu': f.code || '-',
                'Bulgu Başlığı': f.title || '-',
                'Durum': f.status || '-',
                'Vade Tarihi': f.dueDate ? formatDate(f.dueDate) : '-'
            }))
            : [{
                'Denetim Kodu': code,
                'Denetim Adı': audit.title || '-',
                'Birim': audit.department || user?.department || '-',
                'Dönem': audit.period || '2026',
                'Durum': audit.status || '-',
                'Tebliğ Edilen Bulgu': '0 Bulgu'
            }];

        auditApi.exportToPDF(rows, `${code} - ${audit.title || 'Denetim Özeti'}`);
        showToast(`${code} denetim özeti PDF olarak indirildi.`, 'success');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[calc(100vh-120px)] w-full">
                <LoadingState message="Birim denetimleri yükleniyor..." className="bg-transparent" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Birim Denetimleri"
                subtitle={`${user?.department || 'Biriminiz'} bünyesinde gerçekleştirilen denetim ve inceleme faaliyetlerinin takibi`}
            />

            <PageToolbar
                searchPlaceholder="Denetim adı veya kodu ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={() => loadAudits(false)}
                showExportButton={true}
                onExportClick={() => {
                    auditApi.exportToExcel(
                        filteredAudits.map((a: any) => ({
                            'Denetim Kodu': getAuditCode(a, '-'),
                            'Denetim Görevi Adı': a.title,
                            'Birim': a.department || '-',
                            'Dönem': a.period || '2026',
                            'Başlangıç': formatDate(a.startDate || a.plannedStartDate),
                            'Bitiş': formatDate(a.endDate || a.plannedEndDate),
                            'Tebliğ Edilen Bulgu Sayısı': Array.isArray(a.findings) ? a.findings.length : 0,
                            'Durum': a.status
                        })),
                        'Birim Denetimleri'
                    );
                }}
                filters={
                    <DataFilterPanel
                        data={audits}
                        onClear={() => {
                            setStatusFilter([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'status',
                                label: 'Denetim Durumu',
                                accessor: 'status',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'Planlandı', label: 'Planlandı' },
                                    { value: 'Devam Ediyor', label: 'Devam Ediyor' },
                                    { value: 'Raporlanıyor', label: 'Raporlanıyor' },
                                    { value: 'Raporlandı', label: 'Raporlandı' },
                                    { value: 'Tamamlandı', label: 'Tamamlandı' },
                                ],
                            },
                        ]}
                    />
                }
            />

            <DataTable
                columns={[
                    {
                        key: 'code',
                        header: 'Denetim Kodu',
                        width: '150px',
                        render: (item: any) => <CodeBadge code={getAuditCode(item)}/>
                    },
                    {
                        key: 'title',
                        header: 'Denetim Görevi Adı',
                        sortable: true,
                        render: (item: any) => (
                            <div>
                                <div className="font-bold text-gray-900">{item.title}</div>
                                <div className="text-[11px] text-gray-500 mt-0.5">
                                    Gözetim Sorumlusu: {item.supervisorUser?.displayName || item.supervisor || 'Teftiş Kurulu'}
                                </div>
                            </div>
                        )
                    },
                    {
                        key: 'period',
                        header: 'Dönem / Tarih',
                        width: '190px',
                        render: (item: any) => (
                            <div className="text-xs text-gray-600 tabular-nums">
                                <div>{item.period || '2026'}</div>
                                <div className="text-[10px] text-gray-400">
                                    {formatDate(item.startDate || item.plannedStartDate)} - {formatDate(item.endDate || item.plannedEndDate)}
                                </div>
                            </div>
                        )
                    },
                    {
                        key: 'findingsCount',
                        header: 'Tebliğ Edilen Bulgu',
                        width: '150px',
                        align: 'center',
                        render: (item: any) => {
                            const count = Array.isArray(item.findings) ? item.findings.length : 0;
                            return (
                                <span className="tabular-nums text-xs font-bold text-gray-800 bg-gray-100 px-2.5 py-1 rounded">
                                    {count} Bulgu
                                </span>
                            );
                        }
                    },
                    {
                        key: 'status',
                        header: 'Durum',
                        width: '140px',
                        render: (item: any) => <StatusBadge value={item.status} type="status" />
                    },
                    {
                        key: 'actions',
                        header: 'İşlemler',
                        width: '230px',
                        align: 'center',
                        render: (item: any) => (
                            <div className="flex items-center justify-center gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    leftIcon={<Eye size={14} />}
                                    onClick={() => setSelectedAudit(item)}
                                >
                                    İncele
                                </Button>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    leftIcon={<Download size={14} />}
                                    onClick={() => handleDownloadSummaryPdf(item)}
                                >
                                    Özet PDF
                                </Button>
                            </div>
                        )
                    }
                ]}
                data={filteredAudits}
                searchTerm={searchTerm}
                onClearFilters={() => {
                    setSearchTerm('');
                    setStatusFilter([]);
                }}
                rowKey="id"
                paginated
                itemsPerPage={10}
            />

            {/* Denetim Özeti ve Tebliğ Edilen Bulgular Modalı */}
            <Modal
                isOpen={Boolean(selectedAudit)}
                onClose={() => setSelectedAudit(null)}
                title="Denetim Özeti ve Tebliğ Edilen Bulgular"
                size="lg"
                footer={
                    <div className="flex justify-between items-center w-full">
                        <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Download size={14} />}
                            onClick={() => selectedAudit && handleDownloadSummaryPdf(selectedAudit)}
                        >
                            Rapor Özeti PDF İndir
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setSelectedAudit(null)}>
                            Kapat
                        </Button>
                    </div>
                }
            >
                {selectedAudit && (
                    <div className="space-y-5">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <CodeBadge code={getAuditCode(selectedAudit)} />
                                <StatusBadge value={selectedAudit.status} type="status" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900">{selectedAudit.title}</h3>
                            {selectedAudit.scope && (
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    <span className="font-semibold text-slate-700">Kapsam:</span> {selectedAudit.scope}
                                </p>
                            )}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 text-xs text-slate-600">
                                <div>
                                    <span className="text-slate-400 block">Dönem</span>
                                    <span className="font-semibold text-slate-800">{selectedAudit.period || '2026'}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block">Başlangıç - Bitiş</span>
                                    <span className="font-semibold text-slate-800">
                                        {formatDate(selectedAudit.startDate || selectedAudit.plannedStartDate)} - {formatDate(selectedAudit.endDate || selectedAudit.plannedEndDate)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block">Gözetim Sorumlusu</span>
                                    <span className="font-semibold text-slate-800">
                                        {selectedAudit.supervisorUser?.displayName || selectedAudit.supervisor || 'Teftiş Kurulu'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h4 className="text-sm font-bold text-slate-800 mb-3">
                                Biriminize Tebliğ Edilen Bulgular ({Array.isArray(selectedAudit.findings) ? selectedAudit.findings.length : 0})
                            </h4>
                            {(!Array.isArray(selectedAudit.findings) || selectedAudit.findings.length === 0) ? (
                                <EmptyState
                                    title="Tebliğ edilmiş bulgu bulunmuyor"
                                    description="Bu denetim kapsamında biriminize tebliğ edilmiş aktif bir bulgu kaydı mevcut değildir."
                                    variant="search"
                                    className="py-6"
                                />
                            ) : (
                                <div className="space-y-2.5 max-h-[320px] overflow-y-auto px-1.5 py-1 -mx-1.5">
                                    {selectedAudit.findings.map((finding: any) => (
                                        <div
                                            key={finding.id}
                                            className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <CodeBadge code={finding.code || `#${String(finding.id).substring(0, 6)}`} />
                                                    <StatusBadge value={finding.status} type="status" />
                                                </div>
                                                <div className="text-sm font-semibold text-slate-900">{finding.title}</div>
                                                <div className="text-xs text-slate-500">
                                                    Vade Tarihi: {finding.dueDate ? formatDate(finding.dueDate) : 'Belirtilmedi'}
                                                </div>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="primary"
                                                rightIcon={<ArrowRight size={14} />}
                                                onClick={() => {
                                                    setSelectedAudit(null);
                                                    router.push(`/audit/unit/findings?id=${finding.id}`);
                                                }}
                                            >
                                                Yanıtla / İncele
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default function UnitAuditsPage() {
    return (
        <RequireRole allowedRoles={['BIRIM_KULLANICISI', 'MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <Suspense fallback={<LoadingState message="Birim denetimleri yükleniyor..." />}>
                <UnitAuditsPageContent />
            </Suspense>
        </RequireRole>
    );
}
