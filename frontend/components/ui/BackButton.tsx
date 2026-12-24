'use client';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { sayfaBul } from '@/lib/navigation';

interface BackButtonProps {
    href?: string;
    onClick?: () => void;
    /** Verilmezse gidilen sayfanın adı yazar */
    label?: string;
    className?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({
    href,
    onClick,
    label,
    className = ''
}) => {
    const displayLabel = label ?? (href && sayfaBul(href)?.ad) ?? 'Geri';

    const content = (
        <>
            <ArrowLeft
                size={18}
                className="transition-transform duration-200 group-hover:-translate-x-1"
            />
            <span>{displayLabel}</span>
        </>
    );

    const baseClass = `
        group inline-flex items-center gap-2 
        text-sm font-bold text-slate-500 
        hover:text-primary transition-colors 
        cursor-pointer
        ${className}
    `;

    if (href) {
        return (
            <Link href={href} className={baseClass}>
                {content}
            </Link>
        );
    }

    return (
        <button type="button" onClick={onClick} className={baseClass}>
            {content}
        </button>
    );
};
