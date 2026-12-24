'use client';
import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export interface SectionCardProps {
    title: string;
    subtitle?: string;
    icon?: React.ReactNode;
    actions?: React.ReactNode;
    children?: React.ReactNode;
    collapsible?: boolean;
    defaultOpen?: boolean;
    compact?: boolean;
    /** Gövde padding'ini kaldırır (içine DataTable / liste gömülecekse) */
    noPadding?: boolean;
    className?: string;
    bodyClassName?: string;
}

/**
 * Merkezi kart bileşeni. Başlık ölçüleri SectionHeader ile birebir aynıdır:
 * px-5 py-3.5 • w-8 h-8 ikon kutusu • text-baslik font-bold başlık • text-xs alt başlık.
 */
export const SectionCard: React.FC<SectionCardProps> = ({
    title,
    subtitle,
    icon,
    actions,
    children,
    collapsible = false,
    defaultOpen = true,
    compact = false,
    noPadding = false,
    className = '',
    bodyClassName = '',
}) => {
    const [isOpen, setIsOpen] = useState(defaultOpen);

    const toggleOpen = () => {
        if (collapsible) setIsOpen(!isOpen);
    };

    return (
        <div className={`bg-white border border-slate-200 rounded-xl shadow-xs ${compact ? 'overflow-visible' : 'overflow-hidden'} ${className}`}>
            <div
                className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 ${compact ? 'bg-slate-50/60 rounded-t-xl' : 'bg-white'} ${
                    collapsible ? 'cursor-pointer select-none hover:bg-slate-50/80 transition-colors' : ''
                }`}
                onClick={toggleOpen}
            >
                <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
                    {icon && (
                        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary shrink-0 [&>svg]:w-4 [&>svg]:h-4">
                            {icon}
                        </div>
                    )}
                    <div className="min-w-0">
                        <h3 className="text-baslik font-bold text-slate-900 tracking-tight leading-snug">
                            {title}
                        </h3>
                        {subtitle && (
                            <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                                {subtitle}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full" onClick={(e) => e.stopPropagation()}>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                    {collapsible && (
                        <button
                            type="button"
                            onClick={toggleOpen}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                        >
                            {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                    )}
                </div>
            </div>

            {(!collapsible || isOpen) && children && (
                <div className={`${noPadding ? '' : compact ? 'p-4' : 'p-5'} ${bodyClassName}`}>{children}</div>
            )}
        </div>
    );
};

export default SectionCard;
