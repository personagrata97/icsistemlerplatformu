import React from 'react';
import { ShieldAlert, User, Clock, Database, Activity, FileText, X, Lock, ArrowLeft, Info, CheckCircle } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DataTable from '@/components/ui/DataTable';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import { formatDateTime, formatAuditActionLabel, translateLogKey } from '@/lib/audit-utils';

export interface AuditLog {
    id: string;
    action: string;
    type: string;
    date: string;
    user: string;
    entity?: string;
    entityId?: string;
    ipAddress?: string;
    details?: string;
    changeData?: any;
}

export function formatLogDetails(details: string): string {
    if (!details) return '-';
    return details;
}

export function renderSmartText(text: string): React.ReactNode {
    return text;
}

// Internal Audit Standard Colors
export const TYPE_COLORS: Record<string, string> = {
    create: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    update: 'bg-blue-100 text-blue-800 border-blue-200',
    delete: 'bg-red-100 text-red-800 border-red-200',
    status: 'bg-amber-100 text-amber-800 border-amber-200',
    login: 'bg-purple-100 text-purple-800 border-purple-200',
    system: 'bg-gray-100 text-gray-800 border-gray-200'
};

export const TYPE_ICONS: Record<string, React.ReactNode> = {
    create: <CheckCircle size={14} />,
    update: <FileText size={14} />,
    delete: <X size={14} />,
    status: <Activity size={14} />,
    login: <User size={14} />,
    system: <Database size={14} />
};

import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

export function StatCard({ title, value, icon, color, bg, onClick, className }: any) {
    const renderIcon = () => {
        if (!icon) return null;
        if (React.isValidElement(icon)) return icon;
        const Icon: any = icon;
        return <Icon className={color} size={24} />;
    };

    return (
        <div onClick={onClick} className={`bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex items-center gap-4 ${className || ''}`}>
            <div className={`p-3 rounded-lg ${bg}`}>
                {renderIcon()}
            </div>
            <div>
                <p className="text-sm text-gray-500 font-medium">{title}</p>
                <p className="text-2xl font-bold text-gray-900">{value}</p>
            </div>
        </div>
    );
}

export function AccessDenied() {
    const { hasRole } = useAuth();
    const pathname = usePathname();
    const isUnit = checkRole(hasRole, ROLES.UNIT);
    const currentMod = pathname?.startsWith('/control')
        ? 'control'
        : pathname?.startsWith('/risk')
        ? 'risk'
        : pathname?.startsWith('/audit')
        ? 'audit'
        : null;
    const returnUrl = isUnit && currentMod ? `/${currentMod}/unit` : currentMod ? `/${currentMod}` : '/';
    const returnLabel = isUnit && currentMod ? "Birim Portalı'na Dön" : 'Ana Panele Dön';

    return (
        <div className="fixed inset-0 z-[100] bg-slate-50 flex items-center justify-center p-4">
            <div className="max-w-md w-full p-8 bg-white rounded-3xl border border-slate-200/90 shadow-2xl text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
                {/* Top Pill */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold">
                    <Lock size={12} className="text-amber-600" />
                    <span>Erişim Kısıtlı • 403</span>
                </div>

                {/* Icon */}
                <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600 shadow-inner">
                    <ShieldAlert size={36} />
                </div>

                {/* Title & Description */}
                <div className="space-y-2">
                    <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Erişim Yetkisi Kısıtlandı</h2>
                    <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto font-medium">
                        Bu sayfaya erişim yetki matrisi kuralları gereğince kısıtlanmıştır. Erişim talepleriniz için lütfen Yetki Yöneticiniz ile iletişime geçiniz.
                    </p>
                </div>

                {/* Action */}
                <div className="pt-2">
                    <Link href={returnUrl}>
                        <Button variant="primary" size="md" leftIcon={<ArrowLeft size={16} />} className="shadow-md font-bold px-6">
                            {returnLabel}
                        </Button>
                    </Link>
                </div>
            </div>
        </div>
    );
}
export function InfoItem({ label, value, icon }: any) {
    return (
        <div className="flex items-center gap-3 p-3 bg-white border border-gray-100 rounded-lg shadow-sm">
            <div className="p-2 bg-gray-50 rounded-md text-gray-500">
                {icon && (React.isValidElement(icon) ? icon : (() => { const Icon: any = icon; return <Icon size={14} />; })())}
            </div>
            <div>
                <p className="text-xs text-gray-400 font-medium">{label}</p>
                <p className="text-sm font-semibold text-gray-900">{value}</p>
            </div>
        </div>
    );
}

export function DiffViewer({ data }: { data: any }) {
    if (!data) return null;
    let parsed = data;
    if (typeof data === 'string') {
        try {
            parsed = JSON.parse(data);
        } catch {
            return <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">{data}</div>;
        }
    }
    if (!parsed || typeof parsed !== 'object') return null;

    const entries = Object.entries(parsed).filter(([k]) => ![
        'id', 'createdAt', 'updatedAt', 'created_at', 'updated_at', 'password', 'passwordHash',
        'supervisorId', 'creatorId', 'unitId', 'auditableUnitId', 'auditId', 'userId',
        'findingId', 'preparerId', 'rootId', 'parentId', 'departmentId', 'assigneeId'
    ].includes(k));
    if (entries.length === 0) return null;

    const isDiff = entries.every(([_, val]: [any, any]) =>
        val && typeof val === 'object' && ('old' in val || 'new' in val)
    );

    const formatVal = (val: any) =>
        val === null || val === undefined || val === ''
            ? '-'
            : typeof val === 'object'
            ? JSON.stringify(val)
            : String(val);

    const rows = entries.map(([field, val]: [string, any]) => ({ field, val }));

    if (!isDiff) {
        return (
            <DataTable<{ field: string; val: any }>
                rowKey="field"
                data={rows}
                paginated
                itemsPerPage={10}
                columns={[
                    { key: 'field', header: 'Alan', width: '35%', sortable: true, render: (r) => <span className="font-semibold text-slate-600">{translateLogKey(r.field)}</span> },
                    { key: 'val', header: 'Değer', sortable: true, render: (r) => <span className="text-slate-800 break-words">{formatVal(r.val)}</span> },
                ]}
            />
        );
    }

    return (
        <DataTable<{ field: string; val: any }>
            rowKey="field"
            data={rows}
            paginated
            itemsPerPage={10}
            columns={[
                { key: 'field', header: 'Alan', width: '30%', sortable: true, render: (r) => <span className="font-semibold text-slate-600">{translateLogKey(r.field)}</span> },
                { key: 'old', header: 'Önceki', render: (r) => <span className="text-red-600">{typeof r.val?.old === 'object' && r.val?.old !== null ? '...' : formatVal(r.val?.old)}</span> },
                { key: 'new', header: 'Yeni', render: (r) => <span className="text-emerald-700">{typeof r.val?.new === 'object' && r.val?.new !== null ? '...' : formatVal(r.val?.new)}</span> },
            ]}
        />
    );
}

export function DetailModal({ log, onClose }: { log: AuditLog, onClose: () => void }) {
    if (!log) return null;
    return (
        <Modal
            isOpen={!!log}
            onClose={onClose}
            size="lg"
            title={formatAuditActionLabel(log.action)}
            footer={<ModalFooter onCancel={onClose} cancelText="Kapat" />}
        >
            <div className="space-y-6">
                {/* Meta Info Grid */}
                <div className="grid grid-cols-2 gap-4">
                    <InfoItem label="Zaman" value={formatDateTime(log.date)} icon={<Clock size={14} />} />
                    <InfoItem label="Kullanıcı" value={log.user} icon={<User size={14} />} />
                    <InfoItem label="İlgili Varlık" value={`${log.entity || '-'} ${log.entityId ? '#' + log.entityId : ''}`} icon={<Database size={14} />} />
                    <InfoItem label="IP Adresi" value={log.ipAddress || 'Sistem İçi'} icon={<Activity size={14} />} />
                </div>

                <div className="border-t border-gray-100 pt-6">
                    <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                        <Activity size={16} className="text-primary" />
                        İşlem Özeti
                    </h4>
                    <div className="bg-gray-50/80 p-5 rounded-2xl text-sm text-gray-700 leading-relaxed border border-gray-200/50">
                        {renderSmartText(formatLogDetails(String(log.details || '-')))}
                    </div>
                </div>

                {/* Change Data (Diff) - Enhanced View */}
                {log.changeData && (
                    <div className="border-t border-gray-100 pt-6">
                        <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                            <FileText size={16} className="text-indigo-600" />
                            Değişiklik Detayları
                        </h4>
                        <DiffViewer data={log.changeData} />
                    </div>
                )}
            </div>
        </Modal>
    );
}
