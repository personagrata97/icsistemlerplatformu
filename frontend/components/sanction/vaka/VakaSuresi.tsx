import React from 'react';
import { formatDate } from '@/lib/format-utils';
import type { VakaSuresi as Sure } from '@/lib/vaka-api';

const RENK: Record<Sure['durum'], string> = { GECIKTI: 'font-semibold text-red-700', YAKLASIYOR: 'font-semibold text-amber-700', NORMAL: 'text-slate-600' };

/** Bildirimin son günü ve kalan iş günü; bildirilmişse bildirim tarihi */
export default function VakaSuresi({ sure, bildirimTarihi }: { sure: Sure | null; bildirimTarihi: string | null }) {
    if (!sure) return bildirimTarihi ? <span className="text-sm text-slate-600">{formatDate(bildirimTarihi)}<span className="block text-xs">Bildirildi</span></span> : <span className="text-sm text-slate-400">-</span>;
    const { kalan } = sure;
    return <span className={`whitespace-nowrap text-sm ${RENK[sure.durum]}`}>{formatDate(sure.sonGun)}<span className="block text-xs">{kalan < 0 ? `${-kalan} iş günü gecikti` : kalan === 0 ? 'Son gün' : `${kalan} iş günü kaldı`}</span></span>;
}
