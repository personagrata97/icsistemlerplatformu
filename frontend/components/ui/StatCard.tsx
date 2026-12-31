'use client';
import React from 'react';
import Link from 'next/link';
import { Info } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import { ANLAM, type Anlam, type AnlamRenkleri } from '@/lib/anlam';
import { RISK_KARTI, type RiskLevel } from '@/lib/risk-colors';

/**
 * Kayıt sayan kart tıklanır ve saydığı kayıtları gösterir: aynı sayfadaki listeyi süzer (`onClick`, genelde `liste.kart(...)`)
 * ya da listenin olduğu sayfayı açar (`href`). Ortalama, oran, süre, tutar ve henüz kaydedilmemiş sonuç `olcu` olarak işaretlenir.
 */
type Tiklama = { href: string; olcu?: never } | { onClick: () => void; olcu?: never } | { olcu: true; href?: never; onClick?: never };

interface KartOzellikleri {
    title: string;
    value: React.ReactNode;
    icon?: any;
    /** Kartın neyi saydığı; renk buradan gelir ve sayı değişince değişmez. */
    tone?: Anlam;
    /** Risk seviyesi sayan kartlarda seviye; renk risk ölçeğinden gelir. */
    risk?: RiskLevel;
    href?: string;
    subtext?: string;
    infoTooltip?: string;
    onClick?: () => void;
    active?: boolean;
    children?: React.ReactNode;
}

export default function StatCard({ title, value, icon, tone = 'info', risk, href, subtext, infoTooltip, onClick, active = false, children }: KartOzellikleri & Tiklama) {
    const renk: Pick<AnlamRenkleri, 'zemin' | 'kenar' | 'simge' | 'halka' | 'secili'> = risk ? RISK_KARTI[risk] : ANLAM[tone];
    const uzunMetin = typeof value === 'string' && value.length > 12;
    const Simge = icon;

    const kart = (
        <div
            className={`${href ? '' : 'sayi-karti '}relative h-full overflow-hidden rounded-xl border bg-white p-3 sm:p-4 shadow-sm transition-shadow group ${renk.kenar} ${onClick || href ? `cursor-pointer select-none hover:shadow-md ${renk.halka}` : ''} ${active ? renk.secili : ''}`}
            onClick={onClick}
            role={onClick ? 'button' : undefined}
            tabIndex={onClick ? 0 : undefined}
            aria-pressed={onClick ? active : undefined}
            onKeyDown={onClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
        >
            <div className={`absolute right-0 top-0 h-24 w-24 -mr-4 -mt-4 rounded-bl-full ${renk.zemin}`} />
            <div className="relative z-10 flex h-full min-h-[72px] flex-col justify-between">
                <div className="flex flex-1 flex-col">
                    <div className="mb-2 flex min-h-[38px] items-start gap-2 sm:gap-2.5">
                        {icon && (
                            <div className={`shrink-0 rounded-lg p-1.5 sm:p-2 ${renk.simge}`}>
                                {React.isValidElement(icon) ? icon : <Simge size={18} />}
                            </div>
                        )}
                        <div className="flex min-w-0 items-start gap-1 pt-0.5">
                            <span className="line-clamp-2 text-kart font-semibold leading-snug text-slate-600">{title}</span>
                            {infoTooltip && (
                                <Tooltip content={infoTooltip} position="top">
                                    <Info size={14} className="max-sm:absolute max-sm:bottom-1 max-sm:right-0 mt-0.5 shrink-0 cursor-help text-slate-400 outline-none hover:text-primary" />
                                </Tooltip>
                            )}
                        </div>
                    </div>
                    <div className={`${uzunMetin ? 'text-lg' : 'text-2xl'} font-bold tracking-tight tabular-nums text-slate-800`}>{value ?? '-'}</div>
                </div>
                {subtext && <p className="mt-2 text-xs font-medium text-slate-500">{subtext}</p>}
                {children && <div className="mt-3">{children}</div>}
            </div>
        </div>
    );

    return href
        ? <Link href={href} className="sayi-karti block h-full rounded-xl no-underline outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{kart}</Link>
        : kart;
}
