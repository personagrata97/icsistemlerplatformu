import React from 'react';
import ActionLink from '@/components/ui/ActionLink';
import SectionHeader from '@/components/ui/SectionHeader';
import { EntityType, ENTITY_CONFIG } from '@/lib/entity-config';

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
    const baslik = title || (widgetType ? widgetTypeTitles[widgetType] : undefined);
    const kart = variant === 'card';

    return (
        <div className={kart ? `card !p-0 h-full flex flex-col overflow-hidden ${className}` : className}>
            <SectionHeader
                title={baslik} subtitle={subtitle} infoTooltip={infoTooltip} variant={kart ? 'card' : 'plain'}
                icon={CustomIcon ?? ENTITY_CONFIG[widgetType ? widgetTypeToEntityMap[widgetType] : 'DASHBOARD'].icon}
                rightContent={(sag || (actionHref && actionLabel)) && <>{sag}{actionHref && actionLabel && <ActionLink href={actionHref} variant="primary">{actionLabel}</ActionLink>}</>}
            />
            <div className={kart ? 'flex min-w-0 flex-1 flex-col p-5' : undefined}>{children}</div>
        </div>
    );
}
