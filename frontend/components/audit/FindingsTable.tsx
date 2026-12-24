import React from 'react';
import { Search, FolderOpen } from 'lucide-react';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import FindingActionButtons from './FindingActionButtons';
import DataTable, { Column } from '@/components/ui/DataTable';
import { Finding } from '@/lib/audit-api';

type Tablo = Omit<React.ComponentProps<typeof DataTable<Finding>>, 'columns' | 'data' | 'rowKey'>;

interface FindingsTableProps extends Tablo {
    findings: Finding[];
    onView: (finding: Finding) => void;
    onEdit?: (finding: Finding) => void;
}

const FindingsTable: React.FC<FindingsTableProps> = ({
    findings,
    onView,
    onEdit,
    ...tablo
}) => {
    // Column definitions for DataTable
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
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-1 justify-start w-full min-w-0">
                        <OverflowTooltip content={finding.audit?.title || ''} className="min-w-0">
                            {finding.audit?.title || (finding.auditId ? `Denetim #${finding.auditId}` : '')}
                        </OverflowTooltip>
                        {finding.category && (
                            <>
                                <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0"></span>
                                <span className="truncate max-w-[150px] text-slate-500 shrink-0">{finding.category}</span>
                            </>
                        )}
                        {finding.linkedEthicsReportId && (
                            <>
                                <span className="w-1 h-1 rounded-full bg-blue-300 shrink-0"></span>
                                <span className="flex items-center gap-1 text-2xs font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 tracking-tight shrink-0">
                                    <Search size={10} /> Etik Bağlantılı
                                </span>
                            </>
                        )}
                    </div>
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
            header: 'Müfettiş',
            sortable: false,
            width: '130px',
            align: 'center',
            type: 'user'
        },
        {
            key: 'actions',
            header: 'İşlemler',
            width: '80px',
            align: 'center',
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
