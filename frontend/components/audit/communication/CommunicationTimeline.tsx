'use client';

import React, { useState } from 'react';
import { Mail, Calendar, Presentation, Edit, Trash2, Download, FileSignature, FileText } from 'lucide-react';
import Button from '@/components/ui/Button';
import DataTable, { Column } from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import StatusBadge from '@/components/ui/StatusBadge';
import { exportAssignmentLetterPDF, exportOpeningScopeLetterPDF } from '@/lib/audit-official-letters';

interface CommunicationTimelineProps {
    communications: any[];
    meetings: any[];
    auditDetails?: any;
    staffList?: any[];
    onNewCommunication: (defaultType?: string) => void;
    onNewMeeting: () => void;
    onEditCommunication?: (comm: any) => void;
    onDeleteCommunication?: (comm: any) => void;
    onEditMeeting?: (meeting: any) => void;
    onDeleteMeeting?: (meeting: any) => void;
}

const COMM_TYPE_LABELS: Record<string, { label: string; badge: string }> = {
    ASSIGNMENT_LETTER: { label: 'Görevlendirme Yazısı', badge: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
    OPENING_SCOPE_LETTER: { label: 'Başlangıç & Kapsam', badge: 'text-blue-700 bg-blue-50 border-blue-200' },
    NOTIFICATION: { label: 'Başlangıç & Kapsam', badge: 'text-blue-700 bg-blue-50 border-blue-200' },
    DRAFT_REPORT: { label: 'Taslak Rapor', badge: 'text-amber-700 bg-amber-50 border-amber-200' },
    FINAL_REPORT: { label: 'Kesin Rapor', badge: 'text-emerald-800 bg-emerald-100 border-emerald-300' },
};

export default function CommunicationTimeline({
    communications,
    meetings,
    auditDetails,
    staffList = [],
    onNewCommunication,
    onNewMeeting,
    onEditCommunication,
    onDeleteCommunication,
    onEditMeeting,
    onDeleteMeeting,
}: CommunicationTimelineProps) {
    const [generatingPdf, setGeneratingPdf] = useState<'ASSIGNMENT' | 'OPENING_SCOPE' | null>(null);

    const handleDownload = async (kind: 'ASSIGNMENT' | 'OPENING_SCOPE') => {
        if (!auditDetails) return;
        setGeneratingPdf(kind);
        try {
            if (kind === 'ASSIGNMENT') await exportAssignmentLetterPDF(auditDetails, staffList);
            else await exportOpeningScopeLetterPDF(auditDetails, staffList);
        } finally {
            setGeneratingPdf(null);
        }
    };

    const allEvents = [
        ...communications.map((c) => ({
            ...c,
            _model: 'communication',
            date: c.sentAt || c.created_at || c.createdAt || new Date().toISOString(),
        })),
        ...meetings.map((m) => ({
            ...m,
            _model: 'meeting',
            date: m.meetingDate || m.created_at || m.createdAt || new Date().toISOString(),
        })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const getEventTitle = (event: any) => {
        if (event._model === 'meeting') {
            return event.title || `${event.type === 'OPENING' ? 'Açılış' : event.type === 'CLOSING' ? 'Kapanış' : 'Ara'} Toplantısı`;
        }
        return event.subject;
    };

    const columns: Column<any>[] = [
        {
            key: 'type',
            header: 'Tür',
            width: '175px',
            render: (event) => {
                if (event._model === 'meeting') {
                    return (
                        <div className="inline-flex items-center gap-1.5 text-purple-600 bg-purple-50 px-2 py-1 rounded border border-purple-100">
                            <Presentation size={14} />
                            <span className="text-xs font-semibold">Toplantı</span>
                        </div>
                    );
                }
                const meta = COMM_TYPE_LABELS[event.type] || {
                    label: 'İletişim',
                    badge: 'text-indigo-600 bg-indigo-50 border-indigo-100',
                };
                return (
                    <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border ${meta.badge}`}>
                        <Mail size={14} />
                        <span className="text-xs font-semibold">{meta.label}</span>
                    </div>
                );
            },
        },
        {
            key: 'title',
            header: 'Konu / Başlık',
            sortable: true,
            align: 'left',
            render: (event) => (
                <div className="flex flex-col">
                    <span className="font-medium text-gray-800">{getEventTitle(event)}</span>
                    <span className="text-xs text-gray-500 truncate max-w-md">
                        {event._model === 'meeting' ? event.location || 'Konum belirtilmemiş' : event.content}
                    </span>
                </div>
            ),
        },
        {
            key: 'date',
            header: 'Tarih',
            sortable: true,
            type: 'datetime',
        },
        {
            key: 'status',
            header: 'Durum',
            width: '120px',
            render: (event) => <StatusBadge value={event.status} />,
        },
        {
            key: 'actions',
            header: 'İşlemler',
            width: '80px',
            align: 'center',
            render: (event) => {
                const isComm = event._model === 'communication';
                const canEdit = isComm ? event.status === 'Taslak' && onEditCommunication : onEditMeeting;
                const canDelete = isComm ? event.status === 'Taslak' && onDeleteCommunication : onDeleteMeeting;
                const isAssignment = isComm && event.type === 'ASSIGNMENT_LETTER';
                const isOpening = isComm && (event.type === 'OPENING_SCOPE_LETTER' || event.type === 'NOTIFICATION');

                const items: any[] = [];
                if (auditDetails && (isAssignment || isOpening)) {
                    items.push({
                        label: 'PDF İndir',
                        icon: Download,
                        onClick: () => handleDownload(isAssignment ? 'ASSIGNMENT' : 'OPENING_SCOPE'),
                    });
                }
                if (canEdit) {
                    items.push({
                        label: isComm ? 'Düzenle/Gönder' : 'Düzenle',
                        icon: Edit,
                        onClick: () => (isComm ? onEditCommunication!(event) : onEditMeeting!(event)),
                    });
                }
                if (canDelete) {
                    items.push({
                        label: 'Sil',
                        icon: Trash2,
                        variant: 'danger' as const,
                        onClick: () => (isComm ? onDeleteCommunication!(event) : onDeleteMeeting!(event)),
                    });
                }

                if (items.length === 0) return null;
                return <TableActions items={items} variant="ghost" />;
            },
        },
    ];

    return (
        <DataTable
            title="İletişim, Resmi Yazılar ve Toplantılar"
            description="Denetim Görevlendirme Yazısı, Başlangıç ve Kapsam Mektubu, toplantı tutanakları ve iletişim geçmişi"
            icon={Presentation}
            rightElement={
                <div className="flex flex-wrap gap-2">
                    {auditDetails && (
                        <>
                            <Button
                                type="button"
                                onClick={() => handleDownload('ASSIGNMENT')}
                                isLoading={generatingPdf === 'ASSIGNMENT'}
                                variant="outline"
                                size="sm"
                                leftIcon={<FileSignature size={15} />}
                            >
                                Görevlendirme (PDF)
                            </Button>
                            <Button
                                type="button"
                                onClick={() => handleDownload('OPENING_SCOPE')}
                                isLoading={generatingPdf === 'OPENING_SCOPE'}
                                variant="outline"
                                size="sm"
                                leftIcon={<FileText size={15} />}
                            >
                                Başlangıç Mektubu (PDF)
                            </Button>
                        </>
                    )}
                    <Button
                        type="button"
                        onClick={onNewMeeting}
                        variant="secondary"
                        size="sm"
                        leftIcon={<Calendar size={15} />}
                    >
                        Toplantı Ekle
                    </Button>
                    <Button
                        type="button"
                        onClick={() => onNewCommunication('ASSIGNMENT_LETTER')}
                        variant="primary"
                        size="sm"
                        leftIcon={<Mail size={15} />}
                    >
                        Resmi Yazı / Mail
                    </Button>
                </div>
            }
            columns={columns}
            data={allEvents}
            rowKey={(item) => `${item._model}-${item.id}`}
            emptyIcon={Mail}
            emptyTitle="Henüz İletişim veya Toplantı Kaydı Yok"
            emptyDescription="Görevlendirme yazısı, başlangıç ve kapsam mektubu veya toplantı tutanağı oluşturabilirsiniz."
            paginated={true}
            itemsPerPage={10}
        />
    );
}
