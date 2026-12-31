import React from 'react';
import { paraBirimiAdi } from '@/lib/format-utils';

export interface MoneyTextProps {
    value?: number | string | null;
    currency?: string;
    showSign?: boolean;
    compact?: boolean;
    className?: string;
}

export const MoneyText: React.FC<MoneyTextProps> = ({
    value,
    currency = 'TRY',
    showSign = false,
    compact = false,
    className = '',
}) => {
    if (value === null || value === undefined || value === '') {
        return <span className={`text-slate-400 tabular-nums ${className}`}>-</span>;
    }

    const numValue = typeof value === 'string' ? parseFloat(value) : value;

    if (isNaN(numValue)) {
        return <span className={`text-slate-400 tabular-nums ${className}`}>-</span>;
    }

    const isNegative = numValue < 0;
    const absValue = Math.abs(numValue);

    let formattedValue = '';
    if (compact) {
        if (absValue >= 1_000_000_000) {
            formattedValue = (absValue / 1_000_000_000).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' Milyar';
        } else if (absValue >= 1_000_000) {
            formattedValue = (absValue / 1_000_000).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' Milyon';
        } else if (absValue >= 1_000) {
            formattedValue = (absValue / 1_000).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' Bin';
        } else {
            formattedValue = absValue.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
    } else {
        formattedValue = absValue.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    const sign = isNegative ? '-' : (showSign && numValue > 0 ? '+' : '');

    return (
        <span
            className={`tabular-nums text-right inline-block whitespace-nowrap ${
                isNegative ? 'text-red-600 font-semibold' : 'text-slate-900'
            } ${className}`}
        >
            {sign}{formattedValue} {paraBirimiAdi(currency)}
        </span>
    );
};

export default MoneyText;
