import { AlertCircle, Plus } from 'lucide-react';
import FindingsTable from '@/components/audit/FindingsTable';
import Button from '@/components/ui/Button';
import type { Finding } from '@/lib/audit-api';

interface AuditFindingsTabProps {
    findings: Finding[];
    loading: boolean;
    isLocked?: boolean;
    onAddFinding: () => void;
    onViewFinding: (finding: Finding) => void;
    onEditFinding: (finding: Finding) => void;
}

export default function AuditFindingsTab({ findings, loading, isLocked = false, onAddFinding, onViewFinding, onEditFinding }: AuditFindingsTabProps) {
    return (
        <FindingsTable
            title="Bulgular" icon={AlertCircle} findings={findings} loading={loading} denetimAdi={false} onView={onViewFinding} onEdit={isLocked ? undefined : onEditFinding}
            rightElement={!isLocked && <Button size="sm" yetki="AUDIT:CREATE" leftIcon={<Plus size={14} />} onClick={onAddFinding}>Yeni Bulgu</Button>}
        />
    );
}
