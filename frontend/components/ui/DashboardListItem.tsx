import React from 'react';
import Link from 'next/link';
import CodeBadge from '@/components/ui/CodeBadge';
import StatusBadge from '@/components/ui/StatusBadge';
import OverflowTooltip from '@/components/ui/OverflowTooltip';

export interface DashboardListItemProps {
    href?: string;
    onClick?: () => void;
    code?: string;
    icon?: React.ReactNode;
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    status?: string;
    rightContent?: React.ReactNode;
    className?: string;
}

export default function DashboardListItem({ 
    href, 
    onClick,
    code, 
    icon,
    title, 
    subtitle, 
    status,
    rightContent,
    className = ''
}: DashboardListItemProps) {
    const satir = (
        <div
            onClick={onClick}
            className={`group flex flex-col gap-2 rounded-lg sm:flex-row sm:items-center sm:justify-between sm:gap-3 border border-slate-100 bg-white p-3 transition-all ${href || onClick ? 'cursor-pointer hover:border-primary/40 hover:shadow-sm' : ''} ${className}`}
        >
            <div className="flex w-full min-w-0 flex-1 items-center gap-3">
                {icon && <div className="shrink-0">{icon}</div>}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <OverflowTooltip content={title} className={`text-sm font-medium text-slate-700 max-sm:!whitespace-normal transition-colors ${href || onClick ? 'group-hover:text-primary' : ''}`}>
                        {title}
                    </OverflowTooltip>
                    {(code || subtitle) && (
                        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
                            {code && <span className="shrink-0"><CodeBadge code={code} size="sm" /></span>}
                            {subtitle && <OverflowTooltip content={subtitle} className="min-w-0">{subtitle}</OverflowTooltip>}
                        </div>
                    )}
                </div>
            </div>
            {(rightContent || status) && (
                <div className="flex shrink-0 items-center gap-3" onClick={onClick ? e => e.stopPropagation() : undefined}>
                    {rightContent}
                    {status && <StatusBadge value={status} />}
                </div>
            )}
        </div>
    );

    return href ? <Link href={href} className="block w-full">{satir}</Link> : satir;
}
