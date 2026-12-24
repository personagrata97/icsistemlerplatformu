import React from 'react';
import { clsx } from 'clsx';
import { ANLAM, type Anlam } from '@/lib/anlam';

export type BadgeVariant = Exclude<Anlam, 'neutral'> | 'gray';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
    variant?: BadgeVariant;
    size?: BadgeSize;
    children: React.ReactNode;
}

/** Bütün etiketlerin ölçüsü. Durum ve risk etiketi (StatusBadge) de bunu kullanır. */
export const ETIKET_OLCUSU: Record<BadgeSize, string> = { sm: 'px-2 py-0.5 text-2xs', md: 'px-2.5 py-1 text-xs' };
export const ETIKET_BICIMI = 'inline-flex items-center justify-center font-semibold rounded-full border whitespace-nowrap';

export default function Badge({ variant = 'gray', size = 'md', className, children, ...props }: BadgeProps) {
    return (
        <span className={clsx(ETIKET_BICIMI, ETIKET_OLCUSU[size], ANLAM[variant === 'gray' ? 'neutral' : variant].etiket, className)} {...props}>
            {children}
        </span>
    );
}
