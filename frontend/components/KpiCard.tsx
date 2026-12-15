import React from 'react';
import StatCard from '@/components/ui/StatCard';

interface KpiCardProps {
    title: string;
    value: number;
    unit: string;
    riskLevel: 'GREEN' | 'YELLOW' | 'RED';
    change?: number;
    icon?: React.ReactNode;
    infoTooltip?: string;
}

export default function KpiCard({ title, value, unit, riskLevel, change, icon, infoTooltip }: KpiCardProps) {
    const riskColorMap: Record<string, "green" | "yellow" | "red"> = {
        GREEN: 'green',
        YELLOW: 'yellow',
        RED: 'red',
    };

    const formatValue = () => {
        if (value === null || value === undefined || Number.isNaN(Number(value))) {
            return '—';
        }
        const num = Number(value);
        if (unit === 'YUZDE' || unit === 'ORAN') {
            return `%${(num * 100).toFixed(2)}`;
        }
        return num.toFixed(2);
    };

    const getChangeText = () => {
        if (change === undefined) return undefined;
        const arrow = change >= 0 ? '↑' : '↓';
        return `${arrow} %${Math.abs(change).toFixed(2)} değişim`;
    };

    const getBadge = () => {
        if (riskLevel === 'GREEN') return 'Normal';
        if (riskLevel === 'YELLOW') return 'Uyarı';
        if (riskLevel === 'RED') return 'Kritik';
        return undefined;
    };

    return (
        <StatCard
            title={title}
            value={formatValue()}
            icon={icon}
            color={riskColorMap[riskLevel] || 'gray'}
            subtext={getChangeText()}
            badgeText={getBadge()}
            infoTooltip={infoTooltip}
        // Badge rengi otomatik olarak color prop'undan (red/green/yellow) gelecek
        />
    );
}
