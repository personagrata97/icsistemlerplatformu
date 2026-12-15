'use client';

import React from 'react';
import { Activity, User, Trash2, RotateCcw, Download, Edit2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { BackButton } from '@/components/ui/BackButton';
import { DateDisplay } from '@/components/ui/DateDisplay';

interface AuditDetailHeaderProps {
    auditData: any;
    backUrl: string;
    isDeleted: boolean;
    canDelete: boolean;
    onEdit?: () => void;
    onExport: () => void;
    onDelete: () => Promise<void>;
    onRestore: () => Promise<void>;
}

const AuditDetailHeader: React.FC<AuditDetailHeaderProps> = ({
    auditData,
    backUrl,
    isDeleted,
    canDelete,
    onEdit,
    onExport,
    onDelete,
    onRestore
}) => {
    if (!auditData) return null;

    const getPerformers = () => {
        let teamList: any[] = [];
        try {
            if (Array.isArray(auditData.team)) {
                teamList = auditData.team;
            } else if (typeof auditData.team === 'string') {
                teamList = JSON.parse(auditData.team);
            }
        } catch (e) {
            teamList = [];
        }

        const names = teamList
            .filter((member: any) => member && member.name)
            .map((member: any) => member.name);

        if (names.length > 0) {
            return names.join(', ');
        }
        
        if (Array.isArray(auditData.auditors) && auditData.auditors.length > 0) {
            return auditData.auditors.join(', ');
        }

        return 'Atanmamış';
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-4 mb-2">
                <BackButton href={backUrl} label="Denetimlere Dön" />
            </div>
            
            <div className="flex flex-col lg:flex-row justify-between items-start gap-4 mb-4 pt-4 border-t border-gray-100">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5 mb-2">
                        <h1 className="text-2xl font-bold text-gray-900 leading-tight">{auditData?.title}</h1>
                        {auditData.code && (
                            <Badge variant="primary" size="sm" className="tabular-nums shrink-0">
                                {auditData.code}
                            </Badge>
                        )}
                        {isDeleted && (
                            <Badge variant="danger" size="sm" className="shrink-0">
                                SİLİNMİŞ
                            </Badge>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-500">
                        <span className="flex items-center gap-1.5 min-w-fit">
                            <Activity size={16} className="text-gray-400" />
                            {auditData.type}
                        </span>
                    </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isDeleted && onEdit && (
                        <Button variant="secondary" size="sm" leftIcon={<Edit2 size={15} />} className="whitespace-nowrap" onClick={onEdit}>
                            Düzenle
                        </Button>
                    )}
                    <Button variant="secondary" size="sm" leftIcon={<Download size={15} />} className="whitespace-nowrap" onClick={onExport}>
                        {
                            auditData.status === 'Taslak' || auditData.status === 'Planlandı'
                                ? 'Denetim Bildirimi PDF'
                                : auditData.status === 'Devam Ediyor' || auditData.status === 'Gözden Geçirme'
                                    ? 'Çalışma Planı PDF'
                                    : 'Denetim Planı PDF'
                        }
                    </Button>
                    
                    {isDeleted ? (
                        <Button variant="primary" size="sm" leftIcon={<RotateCcw size={15} />} className="whitespace-nowrap" onClick={onRestore}>
                            Geri Yükle
                        </Button>
                    ) : (
                        canDelete && (
                            <Button variant="danger" size="sm" leftIcon={<Trash2 size={15} />} className="whitespace-nowrap" onClick={onDelete}>
                                Sil
                            </Button>
                        )
                    )}
                </div>
            </div>
        </div>
    );
};

export default AuditDetailHeader;
