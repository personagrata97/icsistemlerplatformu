'use client';
import React from 'react';
import Link from 'next/link';
import { Info } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import { ANLAM, type Anlam, type AnlamRenkleri } from '@/lib/anlam';
import { RISK_KARTI, type RiskLevel } from '@/lib/risk-colors';

interface StatCardProps {
    title: string;
    value: React.ReactNode;
    icon?: any;
    /** Sayının anlamı; renk buradan gelir. Sıfır olan uyarı ve olumsuz sayı gri görünür. */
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

const sifir = (v: React.ReactNode) => v === 0 || v === '0';

export default function StatCard({ title, value, icon, tone = 'info', risk, href, subtext, infoTooltip, onClick, active = false, children }: StatCardProps) {
    const etkisiz = sifir(value) && (Boolean(risk) || tone === 'warning' || tone === 'danger');
    const renk: Pick<AnlamRenkleri, 'zemin' | 'kenar' | 'simge' | 'halka' | 'secili'> = etkisiz ? ANLAM.neutral : risk ? RISK_KARTI[risk] : ANLAM[tone];
    const uzunMetin = typeof value === 'string' && value.length > 12;
    const Simge = icon;

    const kart = (
        <div
            className={`relative h-full overflow-hidden rounded-xl border bg-white p-4 shadow-sm transition-shadow group ${renk.kenar} ${onClick || href ? `cursor-pointer select-none hover:shadow-md ${renk.halka}` : ''} ${active ? renk.secili : ''}`}
            onClick={onClick}
            role={onClick ? 'button' : undefined}
            tabIndex={onClick ? 0 : undefined}
            aria-pressed={onClick ? active : undefined}
            onKeyDown={onClick ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
        >
            <div className={`absolute right-0 top-0 h-24 w-24 -mr-4 -mt-4 rounded-bl-full ${renk.zemin}`} />
            <div className="relative z-10 flex h-full min-h-[72px] flex-col justify-between">
                <div>
                    <div className="mb-2 flex items-start gap-2.5">
                        {icon && (
                            <div className={`shrink-0 rounded-lg p-2 ${renk.simge}`}>
                                {React.isValidElement(icon) ? icon : <Simge size={18} />}
                            </div>
                        )}
                        <div className="flex min-w-0 items-start gap-1 pt-0.5">
                            <span className="line-clamp-2 text-kart font-semibold leading-snug text-slate-600">{title}</span>
                            {infoTooltip && (
                                <Tooltip content={infoTooltip} position="top">
                                    <Info size={14} className="mt-0.5 shrink-0 cursor-help text-slate-400 outline-none hover:text-primary" />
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
        ? <Link href={href} className="block h-full rounded-xl no-underline outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{kart}</Link>
        : kart;
}
