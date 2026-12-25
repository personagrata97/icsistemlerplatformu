import React from 'react';
import { ANLAM, durumAnlami } from '@/lib/anlam';
import { getRiskSoftBadgeClass, normalizeRiskLevel } from '@/lib/risk-colors';
import { ETIKET_BICIMI, ETIKET_OLCUSU, type BadgeSize } from './Badge';

/** `risk`: risk, önem ve öncelik seviyeleri. `status`: kaydın akıştaki durumu ya da sonucu. */
export type BadgeType = 'status' | 'risk';

export interface StatusBadgeProps {
    value?: string | null;
    type?: BadgeType;
    className?: string;
    size?: BadgeSize;
}

/** Risk göstergesinin limitine göre durumu */
const LIMIT_DURUMU: Record<string, string> = { RED: 'Limit Aşımı', YELLOW: 'Erken Uyarı', GREEN: 'Limit İçinde' };

export const StatusBadge: React.FC<StatusBadgeProps> = ({ value, type = 'status', className = '', size = 'md' }) => {
    const ham = value === null || value === undefined ? '' : String(value).trim();
    if (!ham) return <span data-bos="" className="text-slate-400">-</span>;

    const metin = LIMIT_DURUMU[ham] ?? ham;
    const seviye = type === 'risk' && !(ham in LIMIT_DURUMU) ? normalizeRiskLevel(metin) : null;

    return (
        <span className={`${ETIKET_BICIMI} ${ETIKET_OLCUSU[size]} ${seviye ? getRiskSoftBadgeClass(seviye) : ANLAM[durumAnlami(metin)].etiket} ${className}`}>
            {seviye ?? metin}
        </span>
    );
};

export default StatusBadge;
