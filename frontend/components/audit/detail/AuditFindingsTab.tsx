'use client';

import React from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import Button from '@/components/ui/Button';
import FindingsTable from '@/components/audit/FindingsTable';
import SectionHeader from '@/components/ui/SectionHeader';
import { useAuth } from '@/context/AuthContext';

interface AuditFindingsTabProps {
    findings: any[];
    loading: boolean;
    isLocked?: boolean;
    onAddFinding: () => void;
    onViewFinding: (finding: any) => void;
    onEditFinding: (finding: any) => void;
}

const AuditFindingsTab: React.FC<AuditFindingsTabProps> = ({
    findings,
    loading,
    isLocked = false,
    onAddFinding,
    onViewFinding,
    onEditFinding
}) => {
    const { yetkili } = useAuth();
    const canAddFinding = yetkili('AUDIT:CREATE') && !isLocked;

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
                onView={onViewFinding}
                onEdit={isLocked ? undefined : onEditFinding}
            />
        </div>
    );
};

export default AuditFindingsTab;

