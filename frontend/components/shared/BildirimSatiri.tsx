'use client';

import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import DateDisplay from '@/components/ui/DateDisplay';
import { useToast } from '@/components/Toast';
import { ANLAM } from '@/lib/anlam';
import { BILDIRIM_TURU, bildirimApi, type Bildirim } from '@/lib/bildirim-api';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Bildirimler sayfasında ve üst çubuktaki pencerede aynı satır; tıklanınca okundu işaretlenir ve kaydı açar. */
export default function BildirimSatiri({ bildirim: b, kisa, onAc }: { bildirim: Bildirim; kisa?: boolean; onAc?: () => void }) {
    const { showToast } = useToast();
    const { anlam, simge: Simge } = BILDIRIM_TURU[b.type] ?? BILDIRIM_TURU.info;
    const ac = () => {
        if (!b.isRead) bildirimApi.oku(b.id).catch(e => showToast(getUserErrorMessage(e), 'error'));
        if (b.link) onAc?.();
    };
    const icerik = (
        <>
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ANLAM[anlam].simge}`}><Simge size={16} aria-hidden /></span>
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`text-sm ${b.isRead ? 'font-medium text-slate-600' : 'font-semibold text-slate-800'}`}>{b.title}</span>
                    {!kisa && <Badge variant="gray" size="sm">{b.category}</Badge>}
                </span>
                <span className={`mt-0.5 block text-xs leading-relaxed text-slate-500 ${kisa ? 'line-clamp-2' : ''}`}>{b.description}</span>
                <span className={`mt-1 block ${kisa ? '' : 'sm:hidden'}`}><DateDisplay date={b.createdAt} format="datetime" className="text-xs text-slate-500" /></span>
            </span>
            {!kisa && <span className="hidden shrink-0 sm:block"><DateDisplay date={b.createdAt} format="datetime" className="text-xs text-slate-500" /></span>}
            <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${b.isRead ? '' : 'bg-primary'}`} aria-label={b.isRead ? undefined : 'Okunmadı'} role={b.isRead ? undefined : 'img'} />
        </>
    );
    const sinif = `flex w-full items-start gap-3 text-left no-underline transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none ${kisa ? 'px-4 py-3' : 'p-4'}`;
    if (b.link) return <Link href={b.link} onClick={ac} className={sinif}>{icerik}</Link>;
    return b.isRead ? <div className={`${sinif} hover:bg-transparent`}>{icerik}</div> : <button type="button" onClick={ac} className={sinif}>{icerik}</button>;
}
