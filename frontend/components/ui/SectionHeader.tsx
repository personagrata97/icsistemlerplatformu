import React from 'react';
import { Info, LayoutList } from 'lucide-react';
import Tooltip from './Tooltip';

interface SectionHeaderProps {
    title?: string;
    subtitle?: string;
    /** Simge bileşeni ya da hazır simge */
    icon?: React.ElementType | React.ReactElement;
    hideIcon?: boolean;
    /** Başlıktaki sayının neyi kapsadığı */
    infoTooltip?: string;
    rightContent?: React.ReactNode;
    /** `card`: kartın üst şeridi, `plain`: kartsız bölüm başlığı */
    variant?: 'card' | 'plain';
    className?: string;
}

/** Tablo, kart ve panel başlıklarının tek biçimi */
export default function SectionHeader({ title, subtitle, icon, hideIcon = false, infoTooltip, rightContent, variant = 'card', className = '' }: SectionHeaderProps) {
    const Simge = icon ?? LayoutList;
    return (
        <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${variant === 'card' ? 'min-h-[60px] px-5 py-3 border-b border-slate-100 bg-white' : 'mb-3'} ${className}`}>
            <div className="flex min-w-0 items-center gap-2.5">
                {title && !hideIcon && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/15 bg-primary/10 text-primary [&>svg]:h-4 [&>svg]:w-4">
                        {React.isValidElement(Simge) ? Simge : React.createElement(Simge as React.ElementType)}
                    </div>
                )}
                <div className="min-w-0">
                    {title && (
                        <h3 className="flex items-center gap-1.5 text-baslik font-bold leading-snug tracking-tight text-slate-900">
                            {title}
                            {infoTooltip && <Tooltip content={infoTooltip}><Info size={15} className="shrink-0 cursor-help text-slate-400" /></Tooltip>}
                        </h3>
                    )}
                    {subtitle && <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-500">{subtitle}</p>}
                </div>
            </div>
            {rightContent && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">{rightContent}</div>}
        </div>
    );
}
