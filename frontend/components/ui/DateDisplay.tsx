import React from 'react';
import { Calendar } from 'lucide-react';

export type DateFormatOption = 'date' | 'datetime' | 'relative' | Intl.DateTimeFormatOptions;

export interface DateDisplayProps {
    date?: string | Date | number | null;
    value?: string | Date | number | null;
    endDate?: string | Date | number | null;
    showIcon?: boolean;
    className?: string;
    iconSize?: number;
    format?: DateFormatOption;
}

export const DateDisplay: React.FC<DateDisplayProps> = ({
    date,
    value,
    endDate,
    showIcon = false,
    className = '',
    iconSize = 14,
    format = 'date',
}) => {
    const rawDate = date !== undefined ? date : value;

    if (!rawDate) return <span className={`text-slate-400 tabular-nums ${className}`}>-</span>;

    const formatDateValue = (d: string | Date | number): string => {
        try {
            const dateObj = new Date(d);
            if (isNaN(dateObj.getTime())) return '-';

            if (format === 'datetime') {
                const dateStr = dateObj.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                const timeStr = dateObj.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                return `${dateStr} ${timeStr}`;
            }

            if (format === 'relative') {
                const now = new Date();
                const diffMs = now.getTime() - dateObj.getTime();
                const diffSec = Math.floor(diffMs / 1000);
                const diffMin = Math.floor(diffSec / 60);
                const diffHour = Math.floor(diffMin / 60);
                const diffDay = Math.floor(diffHour / 24);

                if (diffSec < 60) return 'Şimdi';
                if (diffMin < 60) return `${diffMin} dakika önce`;
                if (diffHour < 24) return `${diffHour} saat önce`;
                if (diffDay < 30) return `${diffDay} gün önce`;
                return dateObj.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
            }

            if (format === 'date' || typeof format === 'string') {
                return dateObj.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
            }

            // Custom Intl options
            return dateObj.toLocaleDateString('tr-TR', format);
        } catch (e) {
            return '-';
        }
    };

    const dateStr = formatDateValue(rawDate);
    if (dateStr === '-') return <span className={`text-slate-400 tabular-nums ${className}`}>-</span>;

    const endDateStr = endDate ? formatDateValue(endDate) : null;
    const finalStr = endDateStr && endDateStr !== '-' ? `${dateStr} - ${endDateStr}` : dateStr;

    if (!showIcon) {
        return <span className={`whitespace-nowrap font-medium tabular-nums ${className}`}>{finalStr}</span>;
    }

    return (
        <div className={`inline-flex items-center gap-1.5 text-slate-600 ${className}`}>
            <Calendar size={iconSize} className="text-slate-400 shrink-0" />
            <span className="whitespace-nowrap font-medium tabular-nums">{finalStr}</span>
        </div>
    );
};

export default DateDisplay;
