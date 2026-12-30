import { formatDate, formatDateTime } from '@/lib/format-utils';

type Tarih = string | Date | number | null | undefined;

interface DateDisplayProps {
    date?: Tarih;
    value?: Tarih;
    endDate?: Tarih;
    className?: string;
    format?: 'date' | 'datetime';
}

export default function DateDisplay({ date, value, endDate, className = '', format = 'date' }: DateDisplayProps) {
    const yaz = format === 'datetime' ? formatDateTime : formatDate;
    const [bas, son] = [yaz(date !== undefined ? date : value), yaz(endDate)];
    return bas === '-'
        ? <span data-bos="" className={`text-slate-400 tabular-nums ${className}`}>-</span>
        : <span className={`whitespace-nowrap tabular-nums ${className}`}>{son === '-' || son === bas ? bas : `${bas} - ${son}`}</span>;
}
