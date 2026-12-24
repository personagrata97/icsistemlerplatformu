import React from 'react';
import { LucideIcon } from 'lucide-react';
import Tooltip from './Tooltip';

export interface TabItem {
    id: string;
    label: string;
    icon?: LucideIcon;
    disabled?: boolean;
    disabledTooltip?: string;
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

    return (
        <div
            className={`bg-slate-100 p-1 rounded-xl flex flex-wrap items-center gap-1 w-fit max-w-full ${className}`}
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
                        aria-disabled={tab.disabled}
                        aria-pressed={isActive}
                        className={`
                            ${isDense ? 'px-2.5 py-1.5 text-xs gap-1.5' : 'px-3 py-1.5 text-kart gap-1.5'}
                            font-semibold rounded-lg transition-all flex items-center whitespace-nowrap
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
                return tab.disabled && tab.disabledTooltip ? <Tooltip key={tab.id} content={tab.disabledTooltip}>{sekme}</Tooltip> : sekme;
            })}
        </div>
    );
}
