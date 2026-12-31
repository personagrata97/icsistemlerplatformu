import React from 'react';
import { FolderOpen } from 'lucide-react';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import FindingActionButtons from './FindingActionButtons';
import DataTable, { Column } from '@/components/ui/DataTable';
import { Finding } from '@/lib/audit-api';

type Tablo = Omit<React.ComponentProps<typeof DataTable<Finding>>, 'columns' | 'data' | 'rowKey'>;

interface FindingsTableProps extends Tablo {
    findings: Finding[];
    onView: (finding: Finding) => void;
    onEdit?: (finding: Finding) => void;
    /** Denetimin kendi sayfasında denetim adı yinelenmez */
    denetimAdi?: boolean;
}

const FindingsTable: React.FC<FindingsTableProps> = ({
    findings,
    onView,
    onEdit,
    denetimAdi = true,
    ...tablo
}) => {
    const altBilgi = (b: Finding) => [denetimAdi && b.audit?.title, b.category].filter(Boolean).join(' · ');
    const columns: Column<Finding>[] = [
        {
            key: 'code',
            header: 'Bulgu No',
            sortable: true,
            width: '120px',
            align: 'center',
            type: 'code'
        },
        {
            key: 'title',
            header: 'Bulgu Başlığı',
            sortable: true,
            grow: true,
            align: 'left',
            render: (finding: Finding) => (
                <div className="flex flex-col items-start text-left w-full min-w-0">
                    <div className="cell-title w-full min-w-0">
                        <OverflowTooltip content={finding.title} className="line-clamp-2">{finding.title}</OverflowTooltip>
                    </div>
                    <OverflowTooltip content={altBilgi(finding)} className="mt-1 w-full min-w-0 text-xs text-slate-500">{altBilgi(finding)}</OverflowTooltip>
                </div>
            )
        },
        {
            key: 'riskLevel',
            header: 'Risk',
            sortable: false,
            width: '90px',
            align: 'center',
            type: 'risk'
        },
        {
            key: 'status',
            header: 'Durum',
            sortable: true,
            width: '150px',
            align: 'center',
            type: 'status'
        },
        {
            key: 'computedDueDate',
            header: 'Termin Tarihi',
            sortable: true,
            width: '120px',
            align: 'center',
            type: 'date'
        },
        {
            key: 'assignedUser',
            header: 'Sorumlu Müfettiş',
            sortable: false,
            width: '170px',
            align: 'left',
            type: 'user'
        },
        {
            key: 'actions',
            render: (finding: Finding) => (
                <FindingActionButtons finding={finding} onView={onView} onEdit={onEdit} />
            )
        }
    ];

    const enhancedFindings = findings.map(item => ({
        ...item,
        computedDueDate: item.dueDate || null,
    }));

    return (
        <DataTable
            columns={columns}
            data={enhancedFindings}
            rowKey="id"
            onRowClick={onView}
            emptyIcon={FolderOpen}
            emptyTitle="Bulgu yok"
            itemUnit="bulgu"
            {...tablo}
        />
    );
};

export default FindingsTable;
