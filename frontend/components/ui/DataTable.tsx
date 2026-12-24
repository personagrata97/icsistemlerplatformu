'use client';
import Checkbox from '@/components/ui/Checkbox';

import React from 'react';
import LoadingState from './LoadingState';
import EmptyState, { NoResultsState } from './EmptyState';
import Pagination, { usePagination } from './Pagination';
import { LucideIcon, Mail, Phone, Info, LayoutList } from 'lucide-react';
import { getPhotoUrl } from '@/lib/format-utils';
import DateDisplay from './DateDisplay';
import CodeBadge from './CodeBadge';
import StatusBadge from './StatusBadge';
import PersonCell from './PersonCell';
import OverflowTooltip from './OverflowTooltip';
import Tooltip from './Tooltip';
import SectionHeader from './SectionHeader';

export interface Column<T> {
    key: string;
    header: string;
    width?: string;
    align?: 'left' | 'center' | 'right';
    type?: 'text' | 'date' | 'datetime' | 'currency' | 'status' | 'risk' | 'code' | 'user' | 'number' | 'percentage' | 'email' | 'phone' | 'filesize' | (string & {});
    render?: (item: T, index: number) => React.ReactNode;
    sortable?: boolean;
    sortValue?: (item: T) => string | number | Date | null | undefined;
    infoTooltip?: string;
    wrapHeader?: boolean;
    /** Kalan genişliği alır; uzun metin tabloyu taşırmaz, kısaltılır */
    grow?: boolean;
}

/** Satır işlemlerinin sütunu. Başlığı, hizası ve sıralanmaması her tabloda aynıdır; sayfalar yalnızca içeriğini verir. */
const ISLEM_SUTUNU = 'actions';

const RISK_SORT_ORDER: Record<string, number> = {
    CRITICAL: 4,
    KRITIK: 4,
    HIGH: 3,
    YUKSEK: 3,
    MEDIUM: 2,
    ORTA: 2,
    LOW: 1,
    DUSUK: 1,
    MINOR: 1,
    MINIMAL: 0,
};

function getNestedSortValue(obj: unknown, key: string): unknown {
    if (!obj || typeof obj !== 'object') return undefined;
    const record = obj as Record<string, unknown>;
    if (key in record && record[key] !== undefined) return record[key];
    if (key.includes('.')) {
        return key.split('.').reduce<unknown>((acc, part) => {
            if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
                return (acc as Record<string, unknown>)[part];
            }
            return undefined;
        }, obj);
    }
    return undefined;
}

function normalizeSortPrimitive(raw: unknown, col?: Column<any>): { kind: 'empty' | 'number' | 'string'; val: number | string } {
    if (raw === null || raw === undefined || raw === '') return { kind: 'empty', val: '' };

    let v = raw;
    if (typeof v === 'object' && !(v instanceof Date)) {
        const obj = v as Record<string, unknown>;
        v = obj.name ?? obj.title ?? obj.label ?? obj.fullName ?? obj.code ?? obj.id ?? '';
        if (v === '' || v === null || v === undefined) return { kind: 'empty', val: '' };
    }

    if (v instanceof Date) {
        const t = v.getTime();
        return Number.isNaN(t) ? { kind: 'empty', val: '' } : { kind: 'number', val: t };
    }

    if (typeof v === 'boolean') {
        return { kind: 'number', val: v ? 1 : 0 };
    }

    if (typeof v === 'number') {
        return Number.isNaN(v) ? { kind: 'empty', val: '' } : { kind: 'number', val: v };
    }

    const str = String(v).trim();
    if (!str) return { kind: 'empty', val: '' };

    if (col?.type === 'risk') {
        const normRisk = str.toUpperCase().replace(/Ü/g, 'U').replace(/İ/g, 'I').replace(/Ş/g, 'S');
        for (const [k, rank] of Object.entries(RISK_SORT_ORDER)) {
            if (normRisk.includes(k)) return { kind: 'number', val: rank };
        }
    }

    if (col?.type === 'date' || col?.type === 'datetime') {
        const trMatch = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
        if (trMatch) {
            const [, d, m, y, hh = '0', mm = '0'] = trMatch;
            return { kind: 'number', val: new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm)).getTime() };
        }
        const parsed = Date.parse(str);
        if (!Number.isNaN(parsed)) return { kind: 'number', val: parsed };
    }

    if (col?.type === 'number' || col?.type === 'currency' || col?.type === 'percentage' || col?.type === 'filesize') {
        const cleaned = str.replace(/[%₺$€\s]/g, '').replace(/\.(?=\d{3}(?:[,.]|$))/g, '').replace(',', '.');
        const num = Number(cleaned);
        if (!Number.isNaN(num) && cleaned !== '') return { kind: 'number', val: num };
    }

    // Auto-detect ISO date strings
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        const parsed = Date.parse(str);
        if (!Number.isNaN(parsed)) return { kind: 'number', val: parsed };
    }

    // Auto-detect Turkish DD.MM.YYYY date strings
    const autoTrDate = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (autoTrDate) {
        const [, d, m, y] = autoTrDate;
        return { kind: 'number', val: new Date(Number(y), Number(m) - 1, Number(d)).getTime() };
    }

    // Auto-detect formatted numbers/percentages/currency even when column type is omitted
    if (/^[+-]?%?\s*\d[\d.,]*\s*(%|₺|TL)?$/i.test(str)) {
        const cleaned = str.replace(/[%₺TL\s]/gi, '').replace(/\.(?=\d{3}(?:,|$))/g, '').replace(',', '.');
        const num = Number(cleaned);
        if (!Number.isNaN(num) && cleaned !== '') return { kind: 'number', val: num };
    }

    return { kind: 'string', val: str };
}

interface DataTableProps<T> {
    columns: Column<T>[];
    data: T[];
    loading?: boolean;
    emptyIcon?: LucideIcon;
    emptyTitle?: string;
    emptyDescription?: string;
    onRowClick?: (item: T) => void;
    rowKey: keyof T | ((item: T) => string);
    className?: string;
    stickyHeader?: boolean;
    striped?: boolean;
    hoverable?: boolean;
    // Pagination
    paginated?: boolean;
    itemsPerPage?: number;
    itemUnit?: string;
    // Manual/Server-side Pagination
    manualPagination?: boolean;
    totalItems?: number;
    currentPage?: number;
    onPageChange?: (page: number) => void;
    // Selection
    selectable?: boolean;
    selectedKeys?: Set<string>;
    onSelectionChange?: (keys: Set<string>) => void;
    // Styling
    rowClassName?: (item: T) => string;
    // Sorting
    sortColumn?: string;
    sortDirection?: 'asc' | 'desc';
    onSort?: (columnKey: string) => void;
    // Header
    title?: string;
    description?: string;
    icon?: LucideIcon;
    rightElement?: React.ReactNode;
    onClearFilters?: () => void;
    searchTerm?: string;
    hasActiveFilters?: boolean;
}

export default function DataTable<T>({
    columns: sutunlar,
    data,
    loading = false,
    emptyIcon,
    emptyTitle = 'Sonuç bulunamadı',
    emptyDescription = 'Arama kriterlerinize uygun kayıt bulunamadı.',
    onRowClick,
    rowKey,
    className = '',
    stickyHeader = false,
    striped = false,
    hoverable = true,
    paginated = false,
    itemsPerPage = 10,
    itemUnit = 'kayıt',
    manualPagination = false,
    totalItems: externalTotalItems,
    currentPage: externalCurrentPage,
    onPageChange,
    selectable = false,
    selectedKeys = new Set(),
    onSelectionChange,
    rowClassName,
    sortColumn,
    sortDirection,
    onSort,
    title,
    description,
    icon,
    rightElement,
    onClearFilters,
    searchTerm,
    hasActiveFilters
}: DataTableProps<T>) {
    // Internal sorting state for autonomous mode
    const [internalSortCol, setInternalSortCol] = React.useState<string | undefined>(sortColumn);
    const [internalSortDir, setInternalSortDir] = React.useState<'asc' | 'desc' | undefined>(sortDirection);

    // Sync internal state with props if provided
    React.useEffect(() => {
        if (sortColumn !== undefined) setInternalSortCol(sortColumn);
        if (sortDirection !== undefined) setInternalSortDir(sortDirection);
    }, [sortColumn, sortDirection]);

    const handleSort = (columnKey: string) => {
        if (onSort) {
            onSort(columnKey);
            return;
        }

        // Autonomous sorting logic
        if (internalSortCol === columnKey) {
            setInternalSortDir(internalSortDir === 'asc' ? 'desc' : 'asc');
        } else {
            setInternalSortCol(columnKey);
            setInternalSortDir('asc');
        }
    };

    const safeData = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);

    const columns = React.useMemo(
        () => sutunlar.map(col => (col.key === ISLEM_SUTUNU ? { ...col, header: 'İşlemler', align: 'center' as const } : col)),
        [sutunlar]
    );
    const growVar = columns.some(c => c.grow);
    /** Kaydın adını taşıyan sütun koyu yazılır, kalan metin sütunları düz kalır */
    const baslikSutunu = (columns.find(c => c.grow) ?? columns.find(c => !c.type && c.key !== ISLEM_SUTUNU))?.key;
    const isColSortable = React.useCallback(
        (col: Column<T>) => col.key !== ISLEM_SUTUNU && (onSort ? Boolean(col.sortable) : col.sortable !== false),
        [onSort]
    );

    // Derived sorted data
    const sortedData = React.useMemo(() => {
        if (onSort || !internalSortCol || !internalSortDir) return safeData;

        const targetCol = columns.find((c) => c.key === internalSortCol);

        return [...safeData].sort((a, b) => {
            const rawA = targetCol?.sortValue ? targetCol.sortValue(a) : getNestedSortValue(a, internalSortCol);
            const rawB = targetCol?.sortValue ? targetCol.sortValue(b) : getNestedSortValue(b, internalSortCol);

            const normA = normalizeSortPrimitive(rawA, targetCol);
            const normB = normalizeSortPrimitive(rawB, targetCol);

            if (normA.kind === 'empty' && normB.kind === 'empty') return 0;
            if (normA.kind === 'empty') return 1;
            if (normB.kind === 'empty') return -1;

            let comparison = 0;
            if (normA.kind === 'number' && normB.kind === 'number') {
                comparison = (normA.val as number) - (normB.val as number);
            } else {
                comparison = String(normA.val).localeCompare(String(normB.val), 'tr', {
                    numeric: true,
                    sensitivity: 'base',
                });
            }

            return internalSortDir === 'asc' ? comparison : -comparison;
        });
    }, [safeData, columns, internalSortCol, internalSortDir, onSort]);

    // Client-side pagination hook using potentially sorted data
    const clientPagination = usePagination(sortedData.length, itemsPerPage);

    // Choose between client-side and manual/server-side pagination logic
    const activeSortCol = onSort ? sortColumn : internalSortCol;
    const activeSortDir = onSort ? sortDirection : internalSortDir;

    const currentPage = manualPagination ? (externalCurrentPage ?? 1) : clientPagination.currentPage;
    const totalItems = manualPagination ? (externalTotalItems ?? sortedData.length) : sortedData.length;
    const startIndex = manualPagination ? 0 : clientPagination.startIndex;
    const endIndex = manualPagination ? sortedData.length : clientPagination.endIndex;

    const paginationProps = manualPagination ? {
        currentPage,
        totalItems,
        itemsPerPage,
        itemUnit,
        onPageChange: onPageChange ?? (() => { })
    } : { ...clientPagination.paginationProps, itemUnit };

    const displayData = (paginated && !manualPagination) ? sortedData.slice(startIndex, endIndex) : sortedData;

    const getRowKey = (item: T): string => {
        if (typeof rowKey === 'function') {
            return rowKey(item);
        }
        return String(item[rowKey]);
    };

    // --- Search term highlighting utility ---
    const highlightText = (text: string): React.ReactNode => {
        if (!searchTerm || !text) return text;
        const query = searchTerm.toLocaleLowerCase('tr-TR');
        const lowerText = text.toLocaleLowerCase('tr-TR');
        const idx = lowerText.indexOf(query);
        if (idx === -1) return text;

        const before = text.slice(0, idx);
        const match = text.slice(idx, idx + query.length);
        const after = text.slice(idx + query.length);
        return (
            <>
                {before}
                <mark className="bg-yellow-200 text-inherit rounded-sm px-0.5">{match}</mark>
                {typeof after === 'string' && after.length > 0 ? highlightText(after) : null}
            </>
        );
    };

    const renderCellContent = (item: T, col: Column<T>) => {
        const val = (item as any)[col.key];

        if (col.type === 'code') {
            if (val === null || val === undefined || String(val).trim() === '' || String(val).trim() === '-') {
                return <span className="text-gray-300">-</span>;
            }
            const alignClass = col.align === 'left' ? 'mr-auto' : col.align === 'right' ? 'ml-auto' : 'mx-auto';
            return <CodeBadge code={String(val)} className={alignClass} />;
        }

        if (val === null || val === undefined || val === '') return <span className="text-gray-300">-</span>;

        const alignClass = col.align === 'left' ? '!justify-start' : col.align === 'right' ? '!justify-end' : '!justify-center';

        switch (col.type) {
            case 'date':
                const dateVal = val !== undefined && val !== null ? val : ((item as any).uploadDate || (item as any).createdAt || (item as any).date);
                return (
                    <div className={`cell-date ${alignClass}`}>
                        <DateDisplay date={dateVal} showIcon={true} />
                    </div>
                );
            case 'datetime':
                const dateTimeVal = val !== undefined && val !== null ? val : ((item as any).uploadDate || (item as any).createdAt || (item as any).date);
                return (
                    <div className={`cell-date ${alignClass}`}>
                        <DateDisplay date={dateTimeVal} format="datetime" showIcon={true} />
                    </div>
                );
            case 'currency':
                return <span className="tabular-nums font-medium">{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Number(val))}</span>;
            case 'number':
                return <span className="tabular-nums">{Number(val).toLocaleString('tr-TR')}</span>;
            case 'percentage':
                return <span className="tabular-nums">%{Number(val).toLocaleString('tr-TR')}</span>;
            case 'status':
                return <StatusBadge type="status" value={String(val)} />;
            case 'risk':
                return <StatusBadge type="risk" value={String(val)} />;
            case 'email':
                return (
                    <div className={`flex items-center gap-1.5 text-gray-500 ${alignClass}`}>
                        <Mail size={14} className="shrink-0 text-gray-400" />
                        <span className="text-sm">{String(val)}</span>
                    </div>
                );
            case 'phone':
                return (
                    <div className={`flex items-center gap-1.5 text-gray-500 ${alignClass}`}>
                        <Phone size={14} className="shrink-0 text-gray-400" />
                        <span className="text-sm">{String(val)}</span>
                    </div>
                );
            case 'filesize':
                const sizeVal = val !== undefined && val !== null && val !== '' ? val : ((item as any).fileSize || (item as any).size);
                const formatSize = (v: any) => {
                    if (v === null || v === undefined || v === '') return '-';
                    const bytes = Number(v);
                    if (isNaN(bytes)) return String(v);
                    if (bytes === 0) return '0 KB';
                    const k = 1024;
                    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
                    const i = Math.floor(Math.log(bytes) / Math.log(k));
                    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
                };
                return (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs tabular-nums font-semibold bg-slate-100/80 text-slate-700 border border-slate-200/60 shadow-xs">
                        {formatSize(sizeVal)}
                    </span>
                );
            case 'user':
                const userObj = val && typeof val === 'object' ? val : item as any;
                const nameStr = typeof val === 'object' ? (val.displayName || val.name || `${val.firstName || ''} ${val.lastName || ''}`.trim() || 'İsimsiz') : String(val);
                const titleStr = typeof val === 'object' ? val.title : (val ? undefined : (item as any).userTitle);
                const photoUrlStr = typeof val === 'object' ? val.photoUrl : (item as any).photoUrl;
                const userAlignClass = col.align === 'left' ? 'justify-start' : col.align === 'right' ? 'justify-end' : 'justify-center';
                return (
                    <div className="w-full">
                        <PersonCell name={nameStr} title={titleStr} avatarUrl={photoUrlStr ? getPhotoUrl(photoUrlStr) || undefined : undefined} className={userAlignClass} />
                    </div>
                );
            default:
                const textVal = String(val);
                return (
                    <OverflowTooltip content={textVal} className={`${col.key === baslikSutunu ? 'cell-title hover:text-primary transition-colors' : ''} max-w-[200px] text-left inline-block`}>
                        {highlightText(textVal)}
                    </OverflowTooltip>
                );
        }
    };

    const handleSelectAll = () => {
        if (!onSelectionChange) return;

        const allKeys = safeData.map(item => getRowKey(item));
        const allSelected = allKeys.every(key => selectedKeys.has(key));

        if (allSelected) {
            onSelectionChange(new Set());
        } else {
            onSelectionChange(new Set(allKeys));
        }
    };

    const handleSelectRow = (key: string) => {
        if (!onSelectionChange) return;

        const newSelection = new Set(selectedKeys);
        if (newSelection.has(key)) {
            newSelection.delete(key);
        } else {
            newSelection.add(key);
        }
        onSelectionChange(newSelection);
    };

    const allSelected = safeData.length > 0 && safeData.every(item => selectedKeys.has(getRowKey(item)));
    const someSelected = safeData.some(item => selectedKeys.has(getRowKey(item))) && !allSelected;

    if (loading) {
        return (
            <LoadingState 
                message={title ? `${title} yükleniyor...` : "Veriler yükleniyor..."} 
                className="bg-white/50 rounded-xl"
            />
        );
    }

    const renderTableHeader = () => {
        if (!title && !rightElement) return null;
        return (
            <SectionHeader
                title={title}
                subtitle={description}
                icon={icon || emptyIcon || LayoutList}
                rightContent={rightElement}
                className="!mb-0"
            />
        );
    };

    if (safeData.length === 0) {
        const isFiltered = Boolean(hasActiveFilters || (searchTerm && searchTerm.trim() !== ''));
        if (isFiltered) {
            return (
                <div className={`card !p-0 overflow-hidden ${className}`}>
                    {renderTableHeader()}
                    <NoResultsState
                        searchTerm={searchTerm}
                        onClear={onClearFilters}
                    />
                </div>
            );
        }
        return (
            <div className={`card !p-0 overflow-hidden ${className}`}>
                {renderTableHeader()}
                <div className="p-8">
                    <EmptyState
                        icon={emptyIcon}
                        title={emptyTitle}
                        description={emptyDescription}
                        variant="search"
                    />
                </div>
            </div>
        );
    }

    return (
        <div className={`card !p-0 overflow-hidden ${className}`}>
            {renderTableHeader()}
            <div className="overflow-x-auto">
                <table className="data-table">
                    <thead className={`${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
                        <tr>
                            {selectable && (
                                <th className="tbl-header w-12 !p-0">
                                    <div className="flex items-center justify-center">
                                        <Checkbox
                                            checked={allSelected}
                                            indeterminate={someSelected}
                                            onChange={() => handleSelectAll()}
                                        />
                                    </div>
                                </th>
                            )}
                            {columns.map((col) => {
                                const canSort = isColSortable(col);
                                return (
                                    <th
                                        key={col.key}
                                        style={col.grow ? { width: '100%', minWidth: 220 } : { width: col.width }}
                                        className={`tbl-header ${col.align === 'right' ? '!text-right' : col.align === 'left' ? '!text-left' : '!text-center'} ${col.wrapHeader ? '!whitespace-normal leading-tight' : ''} ${canSort ? 'cursor-pointer select-none hover:brightness-95 transition-all' : ''}`}
                                        onClick={() => canSort && handleSort(col.key)}
                                    >
                                        <div className={`flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                            {col.header}
                                            {col.infoTooltip && (
                                                <Tooltip content={col.infoTooltip}>
                                                    <Info size={14} className="text-gray-400 cursor-help" />
                                                </Tooltip>
                                            )}
                                            {canSort && (
                                                <span className={`text-[10px] leading-none ${activeSortCol === col.key ? 'text-primary opacity-100 font-bold' : 'text-gray-400 opacity-50'}`}>
                                                    {activeSortCol === col.key ? (activeSortDir === 'asc' ? '▲' : '▼') : '⇅'}
                                                </span>
                                            )}
                                        </div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className={striped ? 'divide-y divide-gray-100' : ''}>
                        {displayData.map((item, index) => {
                            const key = getRowKey(item);
                            const isSelected = selectedKeys.has(key);

                            return (
                                <tr
                                    key={key}
                                    onClick={() => onRowClick?.(item)}
                                    className={`
                                        tbl-row
                                        ${striped && index % 2 === 1 ? 'bg-gray-50/30' : ''}
                                        ${onRowClick ? 'cursor-pointer' : ''}
                                        ${isSelected ? 'bg-primary/5' : ''}
                                        ${rowClassName ? rowClassName(item) : ''}
                                        group
                                    `}
                                >
                                    {selectable && (
                                        <td className="!py-0">
                                            <div className="flex items-center justify-center">
                                                <Checkbox
                                                    checked={isSelected}
                                                    onChange={() => handleSelectRow(key)}
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </div>
                                        </td>
                                    )}
                                    {columns.map((col) => {
                                        const rendered = col.render
                                            ? col.render(item, startIndex + index)
                                            : renderCellContent(item, col);
                                        const isActionCol = col.key === ISLEM_SUTUNU;
                                        return (
                                            <td
                                                key={col.key}
                                                className={`${col.grow ? 'max-w-0' : ''} ${col.align === 'right' ? '!text-right' : col.align === 'left' ? '!text-left' : '!text-center'}`}
                                            >
                                                {isActionCol ? (
                                                    <div className={`w-full flex items-center ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                                        {rendered}
                                                    </div>
                                                ) : growVar && !col.grow && typeof rendered === 'string' && rendered.length > 14 ? (
                                                    /* Genişleyen sütun uzun metni tek kelimeye sıkıştırmasın */
                                                    <span className="block min-w-[8.5rem]">{rendered}</span>
                                                ) : rendered}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {paginated && (
                <Pagination {...paginationProps} />
            )}
        </div>
    );
}

// Re-export for convenience
export { usePagination };
