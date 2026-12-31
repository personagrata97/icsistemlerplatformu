'use client';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';

import React from 'react';
import LoadingState from './LoadingState';
import EmptyState, { NoResultsState } from './EmptyState';
import Pagination, { usePagination } from './Pagination';
import { LucideIcon, Mail, Phone, Info, LayoutList } from 'lucide-react';
import { getPhotoUrl, formatMoney, dosyaBoyutu } from '@/lib/format-utils';
import DateDisplay from './DateDisplay';
import CodeBadge from './CodeBadge';
import StatusBadge from './StatusBadge';
import PersonCell from './PersonCell';
import OverflowTooltip from './OverflowTooltip';
import Tooltip from './Tooltip';
import SectionHeader from './SectionHeader';

export interface Column<T> {
    /** `actions` satır işlemlerinin sütunudur; başlığı, hizası ve genişliği tablodan gelir */
    key: string;
    header?: string;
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
    /** Kaydın adı ilk iki sütunda değilse telefondaki kartın başlığı bu sütundur */
    baslik?: boolean;
}

const ISLEM_SUTUNU = 'actions';
/** Değeri olmayan hücre bütün tablolarda aynı görünür. */
const BOS_HUCRE = <span className="text-slate-300">-</span>;

/** Hücrede yalnızca boş değer işareti var mı */
const bosIcerik = (n: React.ReactNode): boolean => n === null || n === undefined || n === false || n === '' || n === '-'
    || (Array.isArray(n) ? n.every(bosIcerik) : React.isValidElement(n) && typeof n.type === 'string' && bosIcerik((n.props as { children?: React.ReactNode }).children));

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
    emptyAction?: { label: string; onClick: () => void };
    onRowClick?: (item: T) => void;
    rowKey: keyof T | ((item: T) => string);
    className?: string;
    stickyHeader?: boolean;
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
    onSort?: (columnKey: string, yon?: 'asc' | 'desc') => void;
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
    emptyTitle = 'Kayıt yok',
    emptyDescription,
    emptyAction,
    onRowClick,
    rowKey,
    className = '',
    stickyHeader = false,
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

    /** Telefonda başlık satırı yoktur; sıralama listeden seçilir */
    const sirala = (secim: string) => {
        const i = secim.lastIndexOf(':'), sutun = secim.slice(0, i), yon = secim.slice(i + 1) as 'asc' | 'desc';
        if (onSort) return onSort(sutun, yon);
        setInternalSortCol(sutun);
        setInternalSortDir(yon);
    };

    // Tablo kabına sığmıyorsa sabit İşlemler sütunu çizgiyle ayrılır
    const [tasiyor, setTasiyor] = React.useState(false);
    const gozlemci = React.useRef<ResizeObserver>();
    const kaydirma = React.useCallback((kap: HTMLDivElement | null) => {
        gozlemci.current?.disconnect();
        if (!kap) return;
        gozlemci.current = new ResizeObserver(() => setTasiyor(kap.scrollWidth > kap.clientWidth + 1));
        gozlemci.current.observe(kap);
        if (kap.firstElementChild) gozlemci.current.observe(kap.firstElementChild);
    }, []);

    const safeData = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);

    const columns = React.useMemo(
        () => sutunlar.map(col => (col.key === ISLEM_SUTUNU ? { ...col, header: 'İşlemler', align: 'center' as const } : col.grow && !col.align ? { ...col, align: 'left' as const } : col)),
        [sutunlar]
    );
    const growVar = columns.some(c => c.grow);
    /** Kaydın adını taşıyan sütun koyu yazılır, kalan metin sütunları düz kalır */
    const baslikSutunu = (columns.find(c => c.grow) ?? columns.find(c => !c.type && c.key !== ISLEM_SUTUNU))?.key;
    /** Telefondaki kartın başlığı: ad ilk iki sütundan birindeyse o, değilse ilk sütun */
    const kartBasligi = columns.find(c => c.baslik)?.key ?? (columns.slice(0, 2).some(c => c.key === baslikSutunu) ? baslikSutunu : columns[0]?.key);
    /** Sıralama oku yalnızca kayıtta karşılaştırılacak değeri olan sütunda çıkar */
    const siralanan = React.useMemo(
        () => new Set(columns.filter(col => col.key !== ISLEM_SUTUNU && (onSort ? col.sortable : col.sortable !== false
            && safeData.some(k => normalizeSortPrimitive(col.sortValue ? col.sortValue(k) : getNestedSortValue(k, col.key), col).kind !== 'empty'))).map(col => col.key)),
        [columns, safeData, onSort]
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
                <mark className="bg-amber-200 text-inherit rounded-sm px-0.5">{match}</mark>
                {typeof after === 'string' && after.length > 0 ? highlightText(after) : null}
            </>
        );
    };

    const renderCellContent = (item: T, col: Column<T>) => {
        const val = (item as any)[col.key];

        if (col.type === 'code') {
            if (val === null || val === undefined || String(val).trim() === '' || String(val).trim() === '-') {
                return BOS_HUCRE;
            }
            const alignClass = col.align === 'left' ? 'mr-auto' : col.align === 'right' ? 'ml-auto' : 'mx-auto';
            return <CodeBadge code={String(val)} className={alignClass} />;
        }

        if (val === null || val === undefined || val === '') return BOS_HUCRE;

        const alignClass = col.align === 'left' ? '!justify-start' : col.align === 'right' ? '!justify-end' : '!justify-center';

        switch (col.type) {
            case 'date':
                return <DateDisplay date={val} />;
            case 'datetime':
                return <DateDisplay date={val} format="datetime" />;
            case 'currency':
                return <span className="whitespace-nowrap tabular-nums">{formatMoney(Number(val))}</span>;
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
                    <div className={`flex items-center gap-1.5 text-slate-500 ${alignClass}`}>
                        <Mail size={14} className="shrink-0 text-slate-400" />
                        <span className="text-sm">{String(val)}</span>
                    </div>
                );
            case 'phone':
                return (
                    <div className={`flex items-center gap-1.5 text-slate-500 ${alignClass}`}>
                        <Phone size={14} className="shrink-0 text-slate-400" />
                        <span className="text-sm">{String(val)}</span>
                    </div>
                );
            case 'filesize':
                return <span className="whitespace-nowrap tabular-nums">{dosyaBoyutu(val)}</span>;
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
                    <OverflowTooltip content={textVal} className={`${col.key === baslikSutunu ? 'cell-title' : ''} ${col.grow ? '' : 'max-w-[200px]'} ${col.align === 'left' ? 'text-left' : col.align === 'right' ? 'text-right' : 'text-center'} align-middle`}>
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
                    <NoResultsState searchTerm={searchTerm} onClear={onClearFilters} />
                </div>
            );
        }
        return (
            <div className={`card !p-0 overflow-hidden ${className}`}>
                {renderTableHeader()}
                <EmptyState variant={emptyDescription === '' ? 'minimal' : 'default'} icon={emptyIcon} title={emptyTitle} description={emptyDescription} action={emptyAction} />
            </div>
        );
    }

    return (
        <div className={`card !p-0 overflow-hidden ${className}`}>
            {renderTableHeader()}
            {siralanan.size > 0 && safeData.length > 1 && (
                <div className="border-b border-slate-100 px-4 py-3 sm:hidden">
                    <CustomSelect
                        size="sm" ariaLabel="Sıralama" placeholder="Sırala"
                        value={activeSortCol && activeSortDir && siralanan.has(activeSortCol) ? `${activeSortCol}:${activeSortDir}` : ''}
                        onChange={v => sirala(v as string)}
                        options={columns.filter(c => siralanan.has(c.key)).flatMap(c => [{ value: `${c.key}:asc`, label: `${c.header}, artan` }, { value: `${c.key}:desc`, label: `${c.header}, azalan` }])}
                    />
                </div>
            )}
            <div ref={kaydirma} className={`overflow-x-auto ${tasiyor ? 'tasan' : ''}`}>
                <table className="data-table">
                    <thead className={`${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
                        <tr>
                            {selectable && (
                                <th className="tbl-header w-12">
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
                                const canSort = siralanan.has(col.key);
                                return (
                                    <th
                                        key={col.key}
                                        style={col.grow ? { minWidth: 260 } : { width: growVar ? col.width ?? '1px' : col.width }}
                                        className={`tbl-header ${col.key === ISLEM_SUTUNU ? 'tbl-islem' : ''} ${col.align === 'right' ? 'text-right' : col.align === 'left' ? 'text-left' : 'text-center'} ${col.wrapHeader ? 'whitespace-normal leading-tight' : ''} ${canSort ? 'cursor-pointer select-none hover:brightness-95 transition-all' : ''}`}
                                        onClick={() => canSort && handleSort(col.key)}
                                    >
                                        <div className={`flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                            {col.header}
                                            {col.infoTooltip && (
                                                <Tooltip content={col.infoTooltip}>
                                                    <Info size={14} className="text-slate-400 cursor-help" />
                                                </Tooltip>
                                            )}
                                            {canSort && (
                                                <span className={`text-2xs leading-none ${activeSortCol === col.key ? 'text-primary opacity-100 font-bold' : 'text-slate-400 opacity-50'}`}>
                                                    {activeSortCol === col.key ? (activeSortDir === 'asc' ? '▲' : '▼') : '⇅'}
                                                </span>
                                            )}
                                        </div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {displayData.map((item, index) => {
                            const key = getRowKey(item);
                            const isSelected = selectedKeys.has(key);

                            return (
                                <tr
                                    key={key}
                                    onClick={() => onRowClick?.(item)}
                                    className={`
                                        tbl-row
                                        ${onRowClick ? 'cursor-pointer' : ''}
                                        ${isSelected ? 'secili' : ''}
                                        ${rowClassName ? rowClassName(item) : ''}
                                        group
                                    `}
                                >
                                    {selectable && (
                                        <td data-kart="secim">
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
                                        const icerik = col.render
                                            ? col.render(item, startIndex + index)
                                            : renderCellContent(item, col);
                                        const isActionCol = col.key === ISLEM_SUTUNU;
                                        const rendered = !isActionCol && bosIcerik(icerik) ? BOS_HUCRE : icerik;
                                        // Telefonda satır karta dönüşür: kod ve ad üstte, boş alan gizli, kalanlar başlığıyla alt alta
                                        const bos = bosIcerik(rendered) || (!col.render && [null, undefined, ''].includes((item as any)[col.key]));
                                        const kart = isActionCol ? 'islem' : col.key === kartBasligi ? 'ad' : bos ? 'bos' : col === columns[0] && col.header ? 'kod' : 'alan';
                                        return (
                                            <td
                                                key={col.key}
                                                data-kart={kart}
                                                data-baslik={col.header}
                                                className={`${isActionCol ? 'tbl-islem' : ''} ${col.grow ? 'max-w-0' : ''} ${col.align === 'right' ? 'whitespace-nowrap text-right' : col.align === 'left' ? 'text-left' : 'text-center'}`}
                                            >
                                                <div className="hucre">{isActionCol ? (
                                                    <div className={`w-full flex items-center ${col.align === 'right' ? 'justify-end' : col.align === 'left' ? 'justify-start' : 'justify-center'}`}>
                                                        {rendered}
                                                    </div>
                                                ) : growVar && !col.grow && typeof rendered === 'string' && rendered.length > 14 ? (
                                                    /* Genişleyen sütun uzun metni tek kelimeye sıkıştırmasın */
                                                    <span className="block min-w-[8.5rem]">{rendered}</span>
                                                ) : rendered}</div>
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
