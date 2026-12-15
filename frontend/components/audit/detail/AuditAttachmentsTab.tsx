'use client';

import React, { useState } from 'react';
import { Paperclip, Plus, Eye, Download, Trash2, FileText, FolderOpen } from 'lucide-react';
import Button from '@/components/ui/Button';
import DataTable, { Column } from '@/components/ui/DataTable';
import TableActions from '@/components/ui/TableActions';
import Modal from '@/components/ui/Modal';
import TruncatedText from '@/components/ui/TruncatedText';
import SectionHeader from '@/components/ui/SectionHeader';
import StatusBadge from '@/components/ui/StatusBadge';

import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

interface Attachment {
    id: string;
    name: string;
    type: string;
    description?: string;
    uploadedBy: string;
    uploadedAt: string;
    size: string;
}

interface AuditAttachmentsTabProps {
    attachments: Attachment[];
    onAddAttachment: () => void;
    onDeleteAttachment: (att: Attachment) => void;
    onDownloadAttachment: (att: Attachment) => void;
    title?: string;
    isReportTab?: boolean;
    emptyTitle?: string;
    emptyDescription?: string;
}

const AuditAttachmentsTab: React.FC<AuditAttachmentsTabProps> = ({
    attachments,
    onAddAttachment,
    onDeleteAttachment,
    onDownloadAttachment,
    title,
    isReportTab = false,
    emptyTitle,
    emptyDescription
}) => {
    const { hasRole } = useAuth();
    const isAuditor = checkRole(hasRole, ROLES.AUDITOR_ALL) || checkRole(hasRole, ROLES.BASIC_MANAGER);
    const isUnit = checkRole(hasRole, ROLES.UNIT);
    const canEditOrDelete = isAuditor && !isUnit;

    const [selectedAttachment, setSelectedAttachment] = useState<Attachment | null>(null);

    const columns: Column<Attachment>[] = [
        {
            key: 'name',
            header: 'Dosya',
            sortable: true,
            align: 'left',
            render: (item) => (
                <div className="flex items-center gap-2">
                    {isReportTab ? (
                        <FileText size={16} className="text-gray-400 shrink-0" />
                    ) : (
                        <Paperclip size={16} className="text-gray-400 shrink-0" />
                    )}
                    <TruncatedText text={item.name} maxWidth="250px" className="font-medium text-gray-800" />
                </div>
            )
        },
        {
            key: 'type',
            header: 'Tür',
            sortable: true,
            width: '100px',
            align: 'center',
            render: (item) => (
                <div className="flex justify-center">
                    <StatusBadge value={item.type} size="sm" />
                </div>
            )
        },
        {
            key: 'description',
            header: 'Açıklama',
            sortable: true,
            align: 'left',
            render: (item) => (
                <TruncatedText text={item.description || '-'} maxWidth="300px" className="text-sm text-gray-500" />
            )
        },
        {
            key: 'uploadedBy',
            header: 'Yükleyen',
            sortable: true,
            align: 'left',
            type: 'user',
            width: '150px'
        },
        {
            key: 'uploadedAt',
            header: 'Tarih',
            sortable: true,
            align: 'left',
            type: 'date',
            width: '120px'
        },
        {
            key: 'size',
            header: 'Boyut',
            sortable: true,
            align: 'left',
            width: '100px',
            render: (item) => {
                const displaySize = (!item.size || item.size === 'Bilinmiyor') ? '-' : item.size;
                return <span className="text-gray-500 font-medium">{displaySize}</span>;
            }
        },
        {
            key: 'actions',
            header: 'İşlemler',
            align: 'center',
            width: '140px',
            render: (item) => {
                const actionItems: any[] = [
                    { label: 'Detayı İncele', icon: Eye, onClick: () => setSelectedAttachment(item) },
                    { label: 'İndir', icon: Download, onClick: () => onDownloadAttachment(item) }
                ];
                if (canEditOrDelete) {
                    actionItems.push({ label: 'Sil', icon: Trash2, variant: 'danger' as const, onClick: () => onDeleteAttachment(item) });
                }
                return (
                    <div onClick={(e) => e.stopPropagation()}>
                        <TableActions items={actionItems} />
                    </div>
                );
            }
        }
    ];

    return (
        <div>
            <DataTable
                title={title || 'Çalışma Kâğıtları'}
                icon={isReportTab ? FileText : Paperclip}
                rightElement={
                    canEditOrDelete ? (
                        <Button size="sm" onClick={onAddAttachment} leftIcon={<Plus size={16} />} variant="primary">
                            {isReportTab ? 'Yeni Rapor Eki Ekle' : 'Yeni Çalışma Kâğıdı Ekle'}
                        </Button>
                    ) : undefined
                }
                columns={columns}
                data={attachments}
                rowKey="id"
                emptyIcon={FolderOpen}
                emptyTitle={emptyTitle || 'Kayıt Bulunamadı'}
                emptyDescription={emptyDescription || 'Denetim sürecinde elde edilen kanıtları ve belgeleri buradan yönetebilirsiniz.'}
                hoverable={true}
                striped={true}
            />

            <Modal
                isOpen={!!selectedAttachment}
                onClose={() => setSelectedAttachment(null)}
                title="Çalışma Kâğıdı Detayı"
                size="md"
            >
                {selectedAttachment && (
                    <div className="space-y-4">
                        <div className="p-4 bg-gray-50 rounded-lg flex items-start gap-3 border border-gray-100">
                            <div className="p-2 bg-white rounded shadow-sm shrink-0">
                                <FileText size={24} className="text-primary" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h4 className="font-semibold text-gray-800 break-all leading-tight">{selectedAttachment.name}</h4>
                                <div className="flex items-center gap-2 mt-2">
                                    <StatusBadge value={selectedAttachment.type} size="sm" />
                                    <span className="text-xs text-gray-500 font-medium">{selectedAttachment.size && selectedAttachment.size !== 'Bilinmiyor' ? selectedAttachment.size : '-'}</span>
                                </div>
                            </div>
                        </div>

                        {selectedAttachment.description && (
                            <div className="p-4 border border-gray-100 rounded-lg">
                                <p className="text-xs font-semibold text-gray-500 mb-1">Açıklama</p>
                                <p className="text-sm text-gray-700">{selectedAttachment.description}</p>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 border border-gray-100 rounded-lg">
                                <p className="text-xs font-semibold text-gray-500 mb-1">Yükleyen</p>
                                <p className="text-sm text-gray-700 font-medium">{selectedAttachment.uploadedBy}</p>
                            </div>
                            <div className="p-4 border border-gray-100 rounded-lg">
                                <p className="text-xs font-semibold text-gray-500 mb-1">Tarih</p>
                                <p className="text-sm text-gray-700 font-medium">{selectedAttachment.uploadedAt}</p>
                            </div>
                        </div>

                        <div className="flex justify-end pt-4 border-t border-gray-100 mt-2">
                            <Button variant="outline" className="min-w-[100px]" onClick={() => setSelectedAttachment(null)}>Kapat</Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default AuditAttachmentsTab;
