import React from 'react';
import ActionLink from '@/components/ui/ActionLink';
import EntityIcon from '@/components/ui/EntityIcon';
import { EntityType, ENTITY_CONFIG } from '@/lib/entity-config';
import Tooltip from '@/components/ui/Tooltip';
import { Info } from 'lucide-react';

// Widget türleri Entity türleriyle örtüşüyor, ancak dashboarda özel isimlendirmeler için bir mapper:
export type WidgetType = 'audits' | 'findings' | 'status' | 'risk' | 'actions' | 'activities' | 'metrics' | 'heatmap' | 'trend' | 'reports' | 'skills' | 'tasks';

export interface DashboardWidgetProps {
    widgetType?: WidgetType;
    
    // Overrides
    title?: string;
    subtitle?: string;
    icon?: React.ElementType; // Sadece zorunlu override için
    variant?: 'card' | 'transparent';
    infoTooltip?: string;
    
    /** Başlığın sağındaki seçim ya da düğme */
    sag?: React.ReactNode;
    actionHref?: string;
    actionLabel?: string;
    children: React.ReactNode;
    className?: string;
}

const widgetTypeToEntityMap: Record<WidgetType, EntityType> = {
    audits: 'AUDIT',
    findings: 'FINDING',
    status: 'REPORT', // Denetim Durumu -> PieChart (Report)
    risk: 'RISK',
    actions: 'ACTION',
    activities: 'ACTIVITY',
    metrics: 'METRIC',
    heatmap: 'HEATMAP',
    trend: 'TREND',
    reports: 'REPORT',
    skills: 'USER',
    tasks: 'ACTION'
};

const widgetTypeTitles: Record<WidgetType, string> = {
    audits: 'Devam Eden Denetimler',
    findings: 'Son Bulgular',
    status: 'Denetim Durumu',
    risk: 'Bulgu Risk Dağılımı',
    actions: 'Bekleyen Aksiyonlar',
    activities: 'Son İşlemler',
    metrics: 'Göstergeler',
    heatmap: 'Risk Isı Haritası',
    trend: 'Aylık Dağılım',
    reports: 'Raporlar',
    skills: 'Yetkinlik Matrisi',
    tasks: 'İşlerim'
};

export default function DashboardWidget({
    widgetType,
    title,
    subtitle,
    icon: CustomIcon,
    variant = 'card',
    infoTooltip,
    sag,
    actionHref,
    actionLabel,
    children,
    className = ''
}: DashboardWidgetProps) {
    const entityType = widgetType ? widgetTypeToEntityMap[widgetType] : 'DASHBOARD';
    const displayTitle = title || (widgetType ? widgetTypeTitles[widgetType] : 'Widget');
    
    const containerClass = variant === 'card' ? `card h-full flex flex-col ${className}` : className;

    return (
        <div className={containerClass}>
            <div className={`flex flex-wrap justify-between items-start gap-x-3 gap-y-2 shrink-0 ${subtitle ? 'mb-6' : 'mb-4'}`}>
                <div className="min-w-[160px] flex-1">
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        {CustomIcon ? (
                            <div className="p-2 rounded-lg shrink-0 bg-primary/10 text-primary">
                                <CustomIcon size={18} />
                            </div>
                        ) : (
                            <EntityIcon type={entityType} size={18} variant="pill" className="shrink-0" />
                        )}
                        <span className="leading-snug">{displayTitle}</span>
                        {infoTooltip && (
                            <Tooltip content={infoTooltip} position="top">
                                <Info size={16} className="text-slate-400 hover:text-primary cursor-help shrink-0 outline-none" />
                            </Tooltip>
                        )}
                    </h3>
                    {subtitle && (
                        <p className="text-xs text-slate-400 mt-1 font-medium leading-snug">{subtitle}</p>
                    )}
                </div>
                {sag}
                {actionHref && actionLabel && (
                    <div className="shrink-0 whitespace-nowrap pt-1">
                        <ActionLink href={actionHref} variant="primary">{actionLabel}</ActionLink>
                    </div>
                )}
            </div>
            <div className={variant === 'card' ? "flex-1 flex flex-col min-w-0" : ""}>
                {children}
            </div>
        </div>
    );
}
