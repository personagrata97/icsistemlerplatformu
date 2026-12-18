'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    RefreshCw,
    AlertCircle,
    CheckCircle,
    Clock,
    ShieldCheck,
    Eye,
    Activity,
    Database,
} from 'lucide-react';
import { clsx } from 'clsx';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import CustomSelect from '@/components/ui/CustomSelect';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { checkRole } from '@/lib/auth-constants';
import { auditApi } from '@/lib/audit-api';
import { getStatusBadgeClass, formatAuditActionLabel } from '@/lib/audit-utils';
import StatCard from '@/components/ui/StatCard';
import {
    AccessDenied,
    DetailModal,
    TYPE_COLORS,
    TYPE_ICONS,
} from '@/components/audit/AuditLogComponents';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface UnifiedAuditLog {
    id: string;
    action: string;
    entity: string;
    entityId: string;
    user: string;
    date: string;
    details: string;
    type: 'create' | 'update' | 'delete' | 'status' | 'login' | 'system';
    changeData?: any;
    ipAddress?: string;
}

interface ModuleLogsPageProps {
    title: string;
    subtitle: string;
    exportFilePrefix: string;
    allowedAdminRoles: string[];
    onHeaderSync?: (title: string, subtitle: string) => void;
}

const ACTION_LABELS: Record<string, string> = {
    ETHICS_QUERY: 'Bildirim Sorgulama',
    ETHICS_SUBMITTED: 'Bildirim Gönderildi',
    MESSAGE_SENT: 'Mesaj Gönderildi',
    REPORT_VIEWED: 'Rapor Görüntülendi',
    LOGIN_SUCCESS: 'Başarılı Giriş',
    LOGIN_FAILED: 'Hatalı Giriş',
    LOGOUT: 'Çıkış Yapıldı',
    EVIDENCE_UPLOADED: 'Kanıt Yüklendi',
    ASSIGNMENT: 'Görev Ataması',
};

export default function ModuleLogsPage({
    title,
    subtitle,
    exportFilePrefix,
    allowedAdminRoles,
    onHeaderSync,
}: ModuleLogsPageProps) {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const [loading, setLoading] = useState(true);
    const [logs, setLogs] = useState<UnifiedAuditLog[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState<string[]>([]);
    const [selectedLog, setSelectedLog] = useState<UnifiedAuditLog | null>(null);
    const [integrityResult, setIntegrityResult] = useState<{
        valid: boolean;
        brokenAt?: string;
        totalChecked: number;
        skippedLegacy: number;
    } | null>(null);
    const [integrityLoading, setIntegrityLoading] = useState(false);
    const [logFilterMode, setLogFilterMode] = useState<'all' | 'today' | 'critical'>('all');
    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);

    const isAdmin = checkRole(hasRole, allowedAdminRoles);

    useEffect(() => {
        onHeaderSync?.(title, subtitle);
    }, [title, subtitle, onHeaderSync]);

    const loadData = useCallback(
        async (showOverlay = true) => {
            if (showOverlay) setLoading(true);
            try {
                const data = (await auditApi.getLogs?.({ page, pageSize: 10 })) || [];
                const rawItems = data?.items || (Array.isArray(data) ? data : []);
                const total = data?.total ?? rawItems.length;

                const enrichedData: UnifiedAuditLog[] = rawItems.map((l: any) => ({
                    ...l,
                    entity: l.entity || l.targetType || 'Sistem',
                    entityId: l.entityId || l.targetId || '',
                    date: l.date || l.createdAt || l.created_at,
                    type:
                        l.type ||
                        (l.action?.includes('Giriş') || l.action?.includes('Çıkış') || l.action?.includes('LOGIN')
                            ? 'login'
                            : l.action?.includes('Sil') || l.action?.includes('DELETE')
                            ? 'delete'
                            : l.action?.includes('Güncel') || l.action?.includes('UPDATE')
                            ? 'update'
                            : 'create'),
                }));
                setLogs(enrichedData);
                setTotalItems(total);
                if (!showOverlay) showToast('İşlem kayıtları güncellendi', 'success');
            } catch (error) {
                console.error('Logs error:', error);
                showToast(getUserErrorMessage(error, 'İşlem kayıtları yüklenemedi'), 'error');
                setLogs([]);
                setTotalItems(0);
            } finally {
                setLoading(false);
            }
        },
        [page, showToast]
    );

    useEffect(() => {
        if (isAdmin) loadData();
        else setLoading(false);
    }, [isAdmin, loadData]);

    if (!isAdmin) return <AccessDenied />;

    const handleIntegrityCheck = async () => {
        setIntegrityLoading(true);
        try {
            const result = await auditApi.verifyLogIntegrity?.();
            setIntegrityResult(result || null);
            if (result?.valid) {
                showToast(`Log bütünlüğü doğrulandı: ${result.totalChecked} kayıt kontrol edildi.`, 'success');
            } else {
                showToast(
                    `GÜVENLİK UYARISI: Denetim izi hash zincirinde bozulma tespit edildi! (${result?.brokenAt ? `Kayıt: ${result.brokenAt}` : 'İnceleme gerekli'}). Zincir otomatik değiştirilmedi.`,
                    'error'
                );
            }
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Bütünlük doğrulama hatası oluştu'), 'error');
        } finally {
            setIntegrityLoading(false);
        }
    };

    const filteredLogs = logs.filter((log) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const matchesSearch =
            !q ||
            log.action?.toLocaleLowerCase('tr-TR').includes(q) ||
            log.user?.toLocaleLowerCase('tr-TR').includes(q) ||
            log.details?.toLocaleLowerCase('tr-TR').includes(q);
        const matchesType = filterType.length === 0 || filterType.includes(log.type);

        let matchesMode = true;
        if (logFilterMode === 'today') {
            matchesMode = !!(log.date && new Date(log.date).toDateString() === new Date().toDateString());
        } else if (logFilterMode === 'critical') {
            matchesMode = log.type === 'delete' || Boolean(log.action?.includes('Yetki'));
        }

        return matchesSearch && matchesType && matchesMode;
    });

    const todayCount = logs.filter((l) => l.date && new Date(l.date).toDateString() === new Date().toDateString()).length;
    const criticalCount = logs.filter((l) => l.type === 'delete' || l.action?.includes('Yetki')).length;

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <PageHeader title={title} subtitle={subtitle} />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 px-1 -mx-1 mb-2">
                <StatCard
                    title="Toplam Kayıt"
                    value={totalItems || logs.length}
                    icon={Database}
                    tone="total"
                    active={logFilterMode === 'all'}
                    onClick={() => setLogFilterMode('all')}
                />
                <StatCard
                    title="Bugünkü İşlem"
                    value={todayCount}
                    icon={Clock}
                    tone="success"
                    active={logFilterMode === 'today'}
                    onClick={() => setLogFilterMode((prev) => (prev === 'today' ? 'all' : 'today'))}
                />
                <StatCard
                    title="Kritik İşlem"
                    value={criticalCount}
                    icon={AlertCircle}
                    tone="warning"
                    active={logFilterMode === 'critical'}
                    onClick={() => setLogFilterMode((prev) => (prev === 'critical' ? 'all' : 'critical'))}
                />
                <button
                    onClick={handleIntegrityCheck}
                    disabled={integrityLoading}
                    className={`text-left p-4 rounded-2xl border transition-all duration-300 ${
                        integrityResult === null
                            ? 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:shadow-md'
                            : integrityResult.valid
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-red-50 border-red-200'
                    }`}
                >
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 text-slate-700">
                            {integrityLoading ? (
                                <LoadingSpinner size="sm" />
                            ) : integrityResult?.valid ? (
                                <CheckCircle size={20} className="text-emerald-600" />
                            ) : (
                                <ShieldCheck size={20} />
                            )}
                        </div>
                        <div>
                            <p className="text-xs text-gray-500 font-medium">Zincir Bütünlüğü</p>
                            <p className="text-sm font-bold text-gray-800">
                                {integrityLoading
                                    ? 'Doğrulanıyor...'
                                    : integrityResult === null
                                    ? 'Doğrula'
                                    : integrityResult.valid
                                    ? `✓ ${integrityResult.totalChecked} kayıt sağlam`
                                    : `✗ ID: ${integrityResult.brokenAt} bozuk`}
                            </p>
                        </div>
                    </div>
                </button>
            </div>

            <PageToolbar
                searchPlaceholder="İşlem, kullanıcı veya detay ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                onRefresh={() => loadData(false)}
                showExportButton={true}
                onExportClick={() => {
                    const typeLabels: Record<string, string> = {
                        create: 'Oluşturma',
                        update: 'Güncelleme',
                        delete: 'Silme',
                        status: 'Durum Değişimi',
                        login: 'Giriş/Çıkış',
                        system: 'Sistem',
                    };
                    const rows = filteredLogs.map((log) => ({
                        'Tarih / Saat': log.date ? new Date(log.date).toLocaleString('tr-TR') : '-',
                        'Kullanıcı': log.user || '-',
                        'İşlem': ACTION_LABELS[log.action] || formatAuditActionLabel(log.action) || log.action || '-',
                        'İşlem Türü': typeLabels[log.type] || log.type || '-',
                        'Detay': log.details || '-',
                        'Hedef Türü': log.entity || '-',
                    }));
                    auditApi.exportToExcel(rows, exportFilePrefix);
                    showToast('Excel raporu indirildi', 'success');
                }}
                filters={
                    <DataFilterPanel
                        data={logs}
                        onClear={() => {
                            setFilterType([]);
                            setSearchTerm('');
                        }}
                        fields={[
                            {
                                id: 'type',
                                label: 'İşlem Tipi',
                                accessor: 'type',
                                value: filterType,
                                onChange: setFilterType,
                                labelMap: {
                                    create: 'Oluşturma',
                                    update: 'Güncelleme',
                                    delete: 'Silme',
                                    status: 'Durum Değişimi',
                                    login: 'Giriş/Çıkış',
                                    system: 'Sistem',
                                },
                            },
                        ]}
                    />
                }
            />

            <DataTable
                columns={[
                    {
                        key: 'date',
                        header: 'Zaman / Tarih',
                        type: 'datetime',
                        width: '180px',
                        align: 'center',
                        sortable: true,
                    },
                    {
                        key: 'user',
                        header: 'Kullanıcı',
                        type: 'user',
                        sortable: true,
                        align: 'center',
                    },
                    {
                        key: 'action',
                        header: 'İşlem',
                        align: 'center',
                        sortable: true,
                        render: (log: any) => (
                            <span
                                className={clsx(
                                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border',
                                    getStatusBadgeClass(log.action) !== 'bg-gray-100 text-gray-600'
                                        ? getStatusBadgeClass(log.action)
                                        : TYPE_COLORS[log.type as keyof typeof TYPE_COLORS] ||
                                              'bg-slate-50 text-slate-500 border-slate-100'
                                )}
                            >
                                {TYPE_ICONS[log.type as keyof typeof TYPE_ICONS] || <Activity size={14} />}
                                {formatAuditActionLabel(log.action)}
                            </span>
                        ),
                    },
                    {
                        key: 'actions',
                        header: 'İncele',
                        width: '140px',
                        align: 'center',
                        render: (log: any) => (
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={<Eye size={14} className="text-primary" />}
                                    onClick={() => setSelectedLog(log)}
                                    className="font-semibold shadow-sm px-4 whitespace-nowrap"
                                >
                                    Detayı İncele
                                </Button>
                            </div>
                        ),
                    },
                ]}
                data={filteredLogs}
                loading={loading}
                rowKey="id"
                paginated={true}
                manualPagination={true}
                currentPage={page}
                totalItems={totalItems}
                onPageChange={setPage}
                itemsPerPage={10}
                className="shadow-sm border border-gray-100"
                searchTerm={searchTerm}
                onClearFilters={() => {
                    setSearchTerm('');
                    setFilterType([]);
                }}
            />

            {selectedLog && <DetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />}
        </div>
    );
}
