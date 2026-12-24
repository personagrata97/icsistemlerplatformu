import React from 'react';
import { LucideIcon, LayoutList } from 'lucide-react';

type SectionHeaderProps = {
    title?: string;
    subtitle?: string;
    icon?: LucideIcon;
    hideIcon?: boolean;
    rightContent?: React.ReactNode;
    variant?: 'card' | 'plain';
    className?: string;
};

const SectionHeader: React.FC<SectionHeaderProps> = ({
    title,
    subtitle,
    icon,
    hideIcon = false,
    rightContent,
    variant = 'card',
    className = '',
}) => {
    const Icon = icon || (!hideIcon && title ? LayoutList : undefined);
    const baseVariantClasses =
        variant === 'card'
            ? 'px-5 py-3.5 border-b border-slate-100 bg-white'
            : 'mb-3';

    return (
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${baseVariantClasses} ${className}`}>
            <div className="flex items-center gap-2.5 min-w-0">
                {Icon && (
                    <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center shrink-0">
                        <Icon className="text-primary" size={16} />
                    </div>
                )}
                <div className="min-w-0">
                    {title && (
                        <h3 className="text-baslik font-bold text-slate-900 tracking-tight leading-snug">
                            {title}
                        </h3>
                    )}
                    {subtitle && (
                        <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
            {rightContent && (
                <div className="flex items-center gap-2 shrink-0">
                    {rightContent}
                </div>
            )}
        </div>
    );
};

export default SectionHeader;
