'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell } from 'lucide-react';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import { ANLAM } from '@/lib/anlam';
import { bildirimApi, bildirimDinle, bildirimModulu, type BildirimListesi } from '@/lib/bildirim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import BildirimSatiri from './shared/BildirimSatiri';
import { useToast } from './Toast';
import Button from './ui/Button';
import DropdownHeader from './ui/DropdownHeader';
import EmptyState from './ui/EmptyState';
import LoadingState from './ui/LoadingState';
import Tooltip from './ui/Tooltip';

const ADIM = 10;

/** Üst çubuktaki zil: okunmamış sayısı ve son bildirimler. */
export default function NotificationDropdown({ textColor = 'text-slate-400', badgeRingColor = 'ring-white' }: { textColor?: string; badgeRingColor?: string }) {
    const { showToast } = useToast();
    const modul = bildirimModulu(usePathname() ?? '');
    const [acik, setAcik] = useState(false);
    const [adet, setAdet] = useState(ADIM);
    const [okunmamis, setOkunmamis] = useState(0);
    const [liste, setListe] = useState<BildirimListesi | null>(null);
    const kutu = useRef<HTMLDivElement>(null);
    const kapat = useCallback(() => setAcik(false), []);
    useOnClickOutside(kutu, kapat);

    const say = useCallback(() => {
        if (document.visibilityState === 'visible') bildirimApi.okunmamis(modul).then(setOkunmamis).catch(() => undefined);
    }, [modul]);
    const oku = useCallback(() => {
        bildirimApi.listele({ module: modul, pageSize: adet }).then(l => { setListe(l); setOkunmamis(l.ozet.okunmamis); }).catch(e => showToast(getUserErrorMessage(e), 'error'));
    }, [modul, adet, showToast]);

    useEffect(() => {
        say();
        const saat = setInterval(say, 60000);
        document.addEventListener('visibilitychange', say);
        return () => { clearInterval(saat); document.removeEventListener('visibilitychange', say); };
    }, [say]);
    useEffect(() => { setListe(null); setAdet(ADIM); setAcik(false); }, [modul]);
    useEffect(() => { if (acik) oku(); }, [acik, oku]);
    useEffect(() => bildirimDinle(acik ? oku : say), [acik, oku, say]);
    useEffect(() => {
        if (!acik) return;
        const tus = (e: KeyboardEvent) => { if (e.key === 'Escape') setAcik(false); };
        document.addEventListener('keydown', tus);
        return () => document.removeEventListener('keydown', tus);
    }, [acik]);

    return (
        <div className="relative" ref={kutu}>
            <Tooltip content="Bildirimler" position="bottom" disabled={acik}>
                <button
                    type="button"
                    aria-label={okunmamis ? `Bildirimler, ${okunmamis} okunmamış` : 'Bildirimler'}
                    aria-expanded={acik}
                    onClick={() => setAcik(a => !a)}
                    className={`relative rounded-lg p-2 ${textColor} transition-colors hover:bg-primary/5 hover:text-primary`}
                >
                    <Bell size={20} />
                    {okunmamis > 0 && (
                        <span className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-2xs font-bold tabular-nums text-white ring-2 ${ANLAM.danger.dolu} ${badgeRingColor}`}>
                            {okunmamis > 99 ? '99+' : okunmamis}
                        </span>
                    )}
                </button>
            </Tooltip>

            {acik && (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:mt-0 max-sm:w-auto sm:w-96">
                    <DropdownHeader title="Bildirimler">
                        <Button variant="ghost" size="sm" disabled={!okunmamis && 'Okunmamış bildiriminiz yok.'} onClick={() => bildirimApi.hepsiniOku(modul).catch(e => showToast(getUserErrorMessage(e), 'error'))}>Tümünü Okundu İşaretle</Button>
                    </DropdownHeader>
                    <div className="max-h-[min(26rem,60vh)] overflow-y-auto">
                        {!liste ? <LoadingState message="Bildirimler yükleniyor..." />
                            : liste.items.length ? <div className="divide-y divide-slate-100">{liste.items.map(b => <BildirimSatiri key={b.id} bildirim={b} kisa onAc={kapat} />)}</div>
                                : <EmptyState icon={Bell} title="Bildirim yok" />}
                    </div>
                    {modul ? (
                        <Link href={`/${modul}/notifications`} onClick={kapat} className="block border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center text-xs font-semibold text-primary no-underline hover:bg-primary/5">Tüm Bildirimler</Link>
                    ) : liste && liste.total > liste.items.length && adet < 100 && (
                        <div className="border-t border-slate-100 bg-slate-50 p-1.5 text-center"><Button variant="ghost" size="sm" onClick={() => setAdet(a => Math.min(100, a + 30))}>Daha Fazla Göster</Button></div>
                    )}
                </div>
            )}
        </div>
    );
}
