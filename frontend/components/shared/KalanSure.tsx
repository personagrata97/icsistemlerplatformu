import React from 'react';
import { formatDate } from '@/lib/format-utils';

interface Sure { sonGun: string; kalan: number; durum: 'GECIKTI' | 'YAKLASIYOR' | 'NORMAL' }
const RENK: Record<Sure['durum'], string> = { GECIKTI: 'font-semibold text-red-700', YAKLASIYOR: 'font-semibold text-amber-700', NORMAL: 'text-slate-600' };

/** İşin son günü ve kalan süresi. İş bittiyse bittiği tarih. */
export default function KalanSure({ sure, bitis, bitisAdi, birim = 'iş günü' }: { sure: Sure | null; bitis?: string | null; bitisAdi?: string; birim?: 'iş günü' | 'gün' }) {
    if (!sure) return bitis ? <span className="text-sm text-slate-600">{formatDate(bitis)}<span className="block text-xs">{bitisAdi}</span></span> : <span className="text-sm text-slate-400">-</span>;
    const { kalan } = sure;
    return <span className={`whitespace-nowrap text-sm ${RENK[sure.durum]}`}>{formatDate(sure.sonGun)}<span className="block text-xs">{kalan < 0 ? `${-kalan} ${birim} gecikti` : kalan === 0 ? 'Son gün' : `${kalan} ${birim} kaldı`}</span></span>;
}
