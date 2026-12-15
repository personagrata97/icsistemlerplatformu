'use client';

import React, { useMemo } from 'react';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import CustomSelect from '@/components/ui/CustomSelect';
import { buildFilterOptions, FilterOption } from '@/lib/filter-utils';

export interface DataFilterField<T> {
    id: string;
    label: string;
    accessor: keyof T | ((item: T) => unknown);
    value: string[];
    onChange: (val: string[]) => void;
    baseOptions?: FilterOption[];
    staticOptions?: FilterOption[];
    labelMap?: Record<string, string>;
    placeholder?: string;
    isMulti?: boolean;
    showSearch?: boolean;
}

interface DataFilterPanelProps<T> {
    data: T[];
    fields: DataFilterField<T>[];
    onClear: () => void;
    label?: string;
    extraActiveCount?: number;
    extraContent?: React.ReactNode;
    className?: string;
}

/**
 * Merkezi, tablo verisiyle otomatik senkronize filtre bileşeni.
 * Her filtre alanı kendi seçeneklerini tablonun canlı verisinden otomatik türetir
 * ve varsa temel seçeneklerle birleştirir — tablo ile filtre asla birbirinden kopmaz.
 */
export default function DataFilterPanel<T>({
    data,
    fields,
    onClear,
    label,
    extraActiveCount = 0,
    extraContent,
    className = '',
}: DataFilterPanelProps<T>) {
    const activeCount = useMemo(
        () =>
            extraActiveCount +
            fields.reduce((sum, f) => sum + (Array.isArray(f.value) ? f.value.length : f.value ? 1 : 0), 0),
        [fields, extraActiveCount]
    );

    const resolvedOptions = useMemo(
        () =>
            fields.map((field) =>
                field.staticOptions
                    ? field.staticOptions
                    : buildFilterOptions(data, field.accessor, field.baseOptions, field.labelMap)
            ),
        [data, fields]
    );

    return (
        <FilterDropdown
            label={label}
            activeCount={activeCount}
            onClear={onClear}
            className={className}
        >
            <div className="space-y-3.5">
                {fields.map((field, idx) => (
                    <div key={field.id}>
                        <CustomSelect
                            label={field.label}
                            value={field.isMulti === false ? (field.value[0] || '') : field.value}
                            onChange={(val) =>
                                field.onChange(Array.isArray(val) ? (val as string[]) : val ? [String(val)] : [])
                            }
                            placeholder={field.placeholder || 'Tümü'}
                            isMulti={field.isMulti !== false}
                            showSearch={field.showSearch}
                            options={resolvedOptions[idx]}
                        />
                    </div>
                ))}
                {extraContent}
            </div>
        </FilterDropdown>
    );
}
