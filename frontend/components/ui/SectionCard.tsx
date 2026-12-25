'use client';
import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import SectionHeader from './SectionHeader';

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

/** Başlıklı kart; başlığı SectionHeader'dan gelir */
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
        <div className={`bg-white border border-slate-200 rounded-xl shadow-xs ${noPadding ? 'overflow-hidden' : ''} ${className}`}>
            <div className={collapsible ? 'cursor-pointer select-none' : undefined} onClick={toggleOpen}>
                <SectionHeader
                    title={title} subtitle={subtitle} icon={React.isValidElement(icon) ? icon : undefined} hideIcon={!icon}
                    className={`${compact ? '!bg-slate-50/60' : collapsible ? 'hover:!bg-slate-50 transition-colors' : ''} ${collapsible && !isOpen ? 'rounded-xl !border-b-0' : 'rounded-t-xl'}`}
                    rightContent={(actions || collapsible) && (
                        <div className="flex flex-wrap items-center gap-2" onClick={e => e.stopPropagation()}>
                            {actions}
                            {collapsible && (
                                <button type="button" aria-label={isOpen ? 'Daralt' : 'Genişlet'} aria-expanded={isOpen} onClick={toggleOpen} className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600">
                                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                </button>
                            )}
                        </div>
                    )}
                />
            </div>

            {(!collapsible || isOpen) && children && (
                <div className={`${noPadding ? '' : compact ? 'p-4' : 'p-5'} ${bodyClassName}`}>{children}</div>
            )}
        </div>
    );
};

export default SectionCard;
