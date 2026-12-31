import React from 'react';
import { getPhotoUrl } from '@/lib/format-utils';
import OverflowTooltip from './OverflowTooltip';

export interface PersonCellProps {
    name?: string;
    title?: string;
    foto?: string | null;
    sicilNo?: string;
    size?: 'sm' | 'md';
    /** Tablo dışında, ad ve ünvan bulunduğu yer kadar uzar */
    genis?: boolean;
    className?: string;
}

/** Fotoğraf, yoksa adın baş harfleri */
export function Avatar({ ad, foto, size = 'md' }: { ad: string; foto?: string | null; size?: 'sm' | 'md' }) {
    const harfler = ad.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toLocaleUpperCase('tr-TR');
    return (
        <div className={`${size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm'} rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-bold tracking-tight shadow-xs overflow-hidden shrink-0`}>
            {foto ? <img src={getPhotoUrl(foto)} alt={ad} className="w-full h-full object-cover" /> : harfler}
        </div>
    );
}

export const PersonCell: React.FC<PersonCellProps> = ({
    name,
    title,
    foto,
    sicilNo,
    size = 'md',
    genis = false,
    className = ''
}) => {
    if (!name || name === '-' || name.trim() === '') {
        return <span className={`text-slate-400 tabular-nums ${className}`}>-</span>;
    }

    const enFazla = genis ? 'max-w-full' : 'max-w-[220px]';
    const titleTextSizeClass = size === 'sm' ? 'text-2xs' : 'text-xs';

    const subtitleText = [title, sicilNo ? `Sicil ${sicilNo}` : null].filter(Boolean).join(' · ');

    return (
        <div className={`flex items-center gap-2.5 py-0.5 ${className}`}>
            <Avatar ad={name} foto={foto} size={size} />
            <div className="flex flex-col items-start min-w-0">
                <OverflowTooltip content={name} className={`font-semibold text-slate-900 truncate ${enFazla}`}>
                    {name}
                </OverflowTooltip>
                {subtitleText && (
                    <OverflowTooltip content={subtitleText} className={`${titleTextSizeClass} text-slate-500 mt-0.5 truncate ${enFazla}`}>
                        {subtitleText}
                    </OverflowTooltip>
                )}
            </div>
        </div>
    );
};

export default PersonCell;
