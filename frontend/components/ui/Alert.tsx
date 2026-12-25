import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Info, type LucideIcon } from 'lucide-react';
import { ANLAM } from '@/lib/anlam';

export type AlertVariant = 'info' | 'warning' | 'error' | 'success';

export interface AlertProps {
    variant?: AlertVariant;
    title: string;
    description?: React.ReactNode;
    icon?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
    size?: 'sm' | 'md';
}

const SIMGE: Record<AlertVariant, LucideIcon> = { info: Info, warning: AlertTriangle, error: AlertCircle, success: CheckCircle };

export default function Alert({ 
    variant = 'info', 
    title, 
    description, 
    icon, 
    action, 
    className = '',
    size = 'md'
}: AlertProps) {
    const renk = ANLAM[variant === 'error' ? 'danger' : variant];
    const Simge = SIMGE[variant];
    const isSm = size === 'sm';
    const IconComponent = icon || <Simge size={isSm ? 16 : 20} />;

    return (
        <div className={`border flex flex-wrap items-center justify-between gap-3 shadow-sm ${renk.zemin} ${renk.kenar} ${className} ${isSm ? 'rounded-lg p-2.5' : 'rounded-xl p-3.5'}`}>
            <div className={`flex min-w-0 flex-1 basis-60 ${description ? 'items-start' : 'items-center'} ${isSm ? 'gap-2.5' : 'gap-3'}`}>
                <div className={`bg-white rounded-lg shadow-sm shrink-0 flex items-center justify-center ${renk.yazi} ${isSm ? 'p-1.5' : 'p-2'}`}>
                    {IconComponent}
                </div>
                <div>
                    <h3 className={`${isSm ? 'text-sm font-semibold' : 'text-sm font-bold sm:text-base'} ${renk.yazi}`}>{title}</h3>
                    {description && (
                        <div className={`${isSm ? 'text-xs' : 'text-sm'} mt-0.5 text-slate-700`}>
                            {description}
                        </div>
                    )}
                </div>
            </div>
            {action && (
                <div className="ml-auto shrink-0">
                    {action}
                </div>
            )}
        </div>
    );
}
