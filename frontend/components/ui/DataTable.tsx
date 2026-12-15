'use client';
import FormInput from '@/components/ui/FormInput';
import Checkbox from '@/components/ui/Checkbox';

import React from 'react';
import LoadingSpinner from './LoadingSpinner';
import LoadingState from './LoadingState';
import EmptyState, { NoResultsState } from './EmptyState';
import Pagination, { usePagination } from './Pagination';
import { LucideIcon, Calendar, Clock, User as UserIcon, Mail, Phone, Info, LayoutList } from 'lucide-react';
import { formatDate, formatDateTime, getPhotoUrl } from '@/lib/format-utils';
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
    infoTooltip?: string;
    wrapHeader?: boolean;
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
    columns,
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

    // Derived sorted data
    const sortedData = React.useMemo(() => {
        if (onSort || !internalSortCol || !internalSortDir) return safeData;

        return [...safeData].sort((a, b) => {
            const aVal = (a as any)[internalSortCol];
            const bVal = (b as any)[internalSortCol];

            if (aVal === bVal) return 0;
            if (aVal === null || aVal === undefined) return 1;
            if (bVal === null || bVal === undefined) return -1;

            // Use localeCompare for strings (Turkish support)
            if (typeof aVal === 'string' && typeof bVal === 'string') {
                const comparison = aVal.localeCompare(bVal, 'tr');
                return internalSortDir === 'asc' ? comparison : -comparison;
            }

            // Default comparison for other types
            const comparison = aVal > bVal ? 1 : -1;
            return internalSortDir === 'asc' ? comparison : -comparison;
        });
    }, [safeData, internalSortCol, internalSortDir, onSort]);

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
                    <OverflowTooltip content={textVal} className="cell-title max-w-[200px] text-left hover:text-primary transition-colors inline-block">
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
        if (isFiltered && onClearFilters) {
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
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    style={{ width: col.width }}
                                    className={`tbl-header ${col.align === 'right' ? '!text-right' : col.align === 'left' ? '!text-left' : '!text-center'} ${col.wrapHeader ? '!whitespace-normal leading-tight' : ''} ${col.sortable ? 'cursor-pointer select-none hover:brightness-95 transition-all' : ''}`}
                                    onClick={() => col.sortable && handleSort(col.key)}
                                >
                                    <div className={`flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                        {col.header}
                                        {col.infoTooltip && (
                                            <Tooltip content={col.infoTooltip}>
                                                <Info size={14} className="text-gray-400 cursor-help" />
                                            </Tooltip>
                                        )}
                                        {col.sortable && (
                                            <span className={`text-[10px] ${activeSortCol === col.key ? 'text-primary opacity-100 font-bold' : 'text-gray-400 opacity-40'}`}>
                                                {activeSortCol === col.key ? (activeSortDir === 'asc' ? '▲' : '▼') : '▼'}
                                            </span>
                                        )}
                                    </div>
                                </th>
                            ))}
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
                                        const isActionCol = col.key === 'actions' || col.key === 'action';
                                        return (
                                            <td
                                                key={col.key}
                                                className={`${col.align === 'right' ? '!text-right' : col.align === 'left' ? '!text-left' : '!text-center'}`}
                                            >
                                                {isActionCol ? (
                                                    <div className={`w-full flex items-center ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                                        {rendered}
                                                    </div>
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
