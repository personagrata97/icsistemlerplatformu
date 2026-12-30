'use client';

import React, { useEffect, useRef } from 'react';
import { LucideIcon } from 'lucide-react';
import { KapaliIpucu } from './Tooltip';
import type { KapaliNeden } from '@/lib/kapali';

export interface TabItem {
    id: string;
    label: string;
    icon?: LucideIcon;
    /** Sekme kapalıysa nedeni */
    disabled?: KapaliNeden;
    count?: number | string;
    badge?: number | string;
}

interface SegmentedTabsProps {
    tabs: TabItem[];
    activeTab: string;
    onChange: (id: string) => void;
    className?: string;
}

export default function SegmentedTabs({ tabs, activeTab, onChange, className = '' }: SegmentedTabsProps) {
    const isDense = tabs.length > 5;
    const serit = useRef<HTMLDivElement>(null);
    // Telefonda sekmeler tek satırda kayar; seçili sekme görünür yere gelir.
    useEffect(() => {
        const kap = serit.current, secili = kap?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (kap && secili) kap.scrollLeft = secili.offsetLeft - (kap.clientWidth - secili.offsetWidth) / 2;
    }, [activeTab]);
    useEffect(() => {
        const kap = serit.current;
        if (!kap) return;
        const kenar = () => {
            const kalan = kap.scrollWidth - kap.clientWidth;
            kap.dataset.sol = kap.scrollLeft > 4 ? '1' : '';
            kap.dataset.sag = kalan - kap.scrollLeft > 4 ? '1' : '';
        };
        kenar();
        const olcum = new ResizeObserver(kenar);
        olcum.observe(kap);
        kap.addEventListener('scroll', kenar, { passive: true });
        return () => { olcum.disconnect(); kap.removeEventListener('scroll', kenar); };
    }, [activeTab, tabs.length]);

    return (
        <div
            ref={serit}
            className={`sekme-seridi kaydirma-gizli relative bg-slate-100 p-1 rounded-xl flex overflow-x-auto sm:flex-wrap sm:overflow-visible items-center gap-1 w-fit max-w-full max-sm:w-full ${className}`}
        >
            {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const Icon = tab.icon;
                const countVal = tab.count !== undefined ? tab.count : tab.badge;

                const sekme = (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => !tab.disabled && onChange(tab.id)}
                        aria-disabled={!!tab.disabled || undefined}
                        aria-pressed={isActive}
                        className={`
                            ${isDense ? 'px-2.5 py-1.5 text-xs gap-1.5' : 'px-3 py-1.5 text-kart gap-1.5'}
                            shrink-0 max-sm:min-h-[36px] max-sm:grow justify-center font-semibold rounded-lg transition-all flex items-center whitespace-nowrap
                            ${isActive
                                ? 'bg-white text-primary shadow-sm ring-1 ring-black/5'
                                : tab.disabled
                                    ? 'text-slate-400 opacity-60 cursor-not-allowed bg-slate-100/50'
                                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                            }
                        `}
                    >
                        {Icon && (
                            <Icon
                                size={isDense ? 14 : 15}
                                className={
                                    isActive
                                        ? 'text-primary shrink-0'
                                        : tab.disabled
                                        ? 'text-slate-400 shrink-0'
                                        : 'text-slate-500 shrink-0'
                                }
                            />
                        )}
                        <span>{tab.label}</span>
                        {countVal !== undefined && (
                            <span
                                className={`px-1.5 py-0.5 text-2xs font-semibold rounded-full leading-none ${
                                    isActive ? 'bg-primary/10 text-primary' : 'bg-slate-200 text-slate-600'
                                }`}
                            >
                                {countVal}
                            </span>
                        )}
                    </button>
                );
                return tab.disabled ? <KapaliIpucu key={tab.id} neden={tab.disabled}>{sekme}</KapaliIpucu> : sekme;
            })}
        </div>
    );
}
