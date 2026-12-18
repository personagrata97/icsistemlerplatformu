'use client';

import React from 'react';
import { clsx } from 'clsx';

export interface DetailMetaItem {
    label: string;
    value: React.ReactNode;
    colSpan?: 1 | 2;
}

export interface DetailMetaGridProps {
    items: DetailMetaItem[];
    columns?: 2 | 3 | 4;
    className?: string;
}

export default function DetailMetaGrid({
    items,
    columns = 2,
    className = '',
}: DetailMetaGridProps) {
    const colClass =
        columns === 4
            ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4'
            : columns === 3
            ? 'grid-cols-1 sm:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2';

    return (
        <div className={clsx('grid gap-4 text-xs bg-white p-4 rounded-xl border border-slate-200', colClass, className)}>
            {items.map((item, idx) => (
                <div
                    key={`${item.label}-${idx}`}
                    className={clsx('flex flex-col gap-1 min-w-0', item.colSpan === 2 && 'sm:col-span-2')}
                >
                    <span className="text-[11px] font-semibold text-slate-500">{item.label}</span>
                    <div className="text-xs font-medium text-slate-800 flex items-center gap-1.5 flex-wrap">
                        {item.value !== undefined && item.value !== null && item.value !== '' ? (
                            item.value
                        ) : (
                            <span className="text-slate-400">Belirtilmedi</span>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}
