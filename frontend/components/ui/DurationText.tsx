import React from 'react';
import Badge from './Badge';

export interface DurationTextProps {
    days?: number | null;
    mode?: 'remaining' | 'elapsed' | 'plain';
    className?: string;
}

export const DurationText: React.FC<DurationTextProps> = ({ days, mode = 'plain', className = '' }) => {
    if (days === undefined || days === null) return <span data-bos="" className="text-slate-400">-</span>;

    if (mode === 'plain') {
        return <span className={`text-slate-700 ${className}`}>{days} gün</span>;
    }

    if (mode === 'remaining') {
        if (days < 0) {
            return (
                <Badge variant="danger" className={`font-medium ${className}`}>
                    {Math.abs(days)} gün gecikti
                </Badge>
            );
        }
        if (days <= 7) {
            return (
                <Badge variant="warning" className={`font-medium ${className}`}>
                    {days} gün kaldı
                </Badge>
            );
        }
        return <span className={`text-slate-600 ${className}`}>{days} gün kaldı</span>;
    }

    if (mode === 'elapsed') {
        return <span className={`text-slate-600 ${className}`}>{days} gün geçti</span>;
    }

    return null;
};

export default DurationText;
