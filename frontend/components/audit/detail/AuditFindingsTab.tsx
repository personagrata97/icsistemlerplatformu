'use client';

import React from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import Button from '@/components/ui/Button';
import FindingsTable from '@/components/audit/FindingsTable';
import SectionHeader from '@/components/ui/SectionHeader';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';

interface AuditFindingsTabProps {
    findings: any[];
    loading: boolean;
    canDelete: boolean;
    isLocked?: boolean;
    onAddFinding: () => void;
    onViewFinding: (finding: any) => void;
    onEditFinding: (finding: any) => void;
    onDeleteFinding: (finding: any) => void;
    onStatusUpdate: (finding: any, status: string) => void;
    onNotify: (finding: any) => void;
}

const AuditFindingsTab: React.FC<AuditFindingsTabProps> = ({
    findings,
    loading,
    canDelete,
    isLocked = false,
    onAddFinding,
    onViewFinding,
    onEditFinding,
    onDeleteFinding,
    onStatusUpdate,
    onNotify
}) => {
    const { hasRole } = useAuth();
    const isUnit = checkRole(hasRole, ROLES.UNIT);
    const isAuditor = checkRole(hasRole, ROLES.AUDITOR_ALL) || checkRole(hasRole, ROLES.BASIC_MANAGER);
    const canAddFinding = isAuditor && !isUnit && !isLocked;

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <SectionHeader 
                title="Bulgular" 
                icon={AlertCircle} 
                rightContent={
                    canAddFinding ? (
                        <Button size="sm" onClick={onAddFinding} className="gap-2">
                            <Plus size={16} /> Yeni Bulgu Ekle
                        </Button>
                    ) : null
                }
            />
            <FindingsTable
                findings={findings}
                loading={loading}
                isUnit={isUnit}
                isManager={canDelete && !isLocked}
                onView={onViewFinding}
                onEdit={onEditFinding}
                onDelete={onDeleteFinding}
                onStatusUpdate={onStatusUpdate}
                onNotify={onNotify}
            />
        </div>
    );
};

export default AuditFindingsTab;

