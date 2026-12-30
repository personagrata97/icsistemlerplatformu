'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { acilirKonum } from '@/lib/acilir-konum';
import type { KapaliNeden } from '@/lib/kapali';
import type { IslemTonu } from '@/lib/islemler';

export interface MenuSatiri {
    anahtar: string;
    ad: string;
    simge: LucideIcon;
    ton: IslemTonu;
    /** Kapalıysa nedeni; adın altında yazılır */
    neden?: KapaliNeden;
    /** Başka bir işlem sürerken kapalı */
    bekle?: boolean;
    onClick: () => void;
}

export const TON: Record<IslemTonu, { satir: string; simge: string }> = {
    default: { satir: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900', simge: 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700 group-hover:shadow-xs' },
    success: { satir: 'text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800', simge: 'bg-emerald-100/50 text-emerald-500 group-hover:bg-emerald-100 group-hover:text-emerald-600' },
    warning: { satir: 'text-amber-700 hover:bg-amber-50 hover:text-amber-800', simge: 'bg-amber-100/50 text-amber-500 group-hover:bg-amber-100 group-hover:text-amber-600' },
    danger: { satir: 'text-red-600 hover:bg-red-50 hover:text-red-700', simge: 'bg-red-100/50 text-red-500 group-hover:bg-red-100 group-hover:text-red-600' },
};
export const PASIF = { satir: 'text-slate-300 cursor-not-allowed', simge: 'bg-slate-50 text-slate-300' };

const DUGME = {
    satir: 'rounded-full w-8 h-8 text-slate-500 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 border border-transparent hover:border-slate-200 shadow-xs',
    yalin: 'rounded-full w-7 h-7 text-slate-400 hover:bg-slate-100 hover:text-slate-900',
    dugme: 'rounded-lg w-9 h-9 text-slate-600 bg-white hover:bg-slate-50 hover:text-slate-900 border border-slate-200 shadow-xs',
};

/** Üç nokta düğmesi ve açılan işlem listesi. Tablo satırları ile kayıt sayfaları aynı menüyü kullanır. */
export default function IslemMenusu({ satirlar, cizgi = -1, gorunum = 'satir', className = '' }: {
    satirlar: MenuSatiri[];
    /** Bu sıradaki satırın üstüne ayırma çizgisi konur */
    cizgi?: number;
    /** satir: tablo · yalin: kart · dugme: öteki düğmelerin yanında aynı boyda */
    gorunum?: 'satir' | 'yalin' | 'dugme';
    className?: string;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleScroll = () => {
            if (isOpen) setIsOpen(false);
        };
        if (isOpen) {
            window.addEventListener('scroll', handleScroll, true);
            window.addEventListener('resize', handleScroll);
        }
        return () => {
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleScroll);
        };
    }, [isOpen]);

    useEffect(() => {
        const listener = (event: MouseEvent | TouchEvent) => {
            if (isOpen && buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
                if (event.target instanceof Element && event.target.closest('[data-dropdown-id="action-menu"]')) {
                    return;
                }
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', listener);
        document.addEventListener('touchstart', listener);
        return () => {
            document.removeEventListener('mousedown', listener);
            document.removeEventListener('touchstart', listener);
        };
    }, [isOpen]);

    const handleOpen = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!isOpen && buttonRef.current) {
            setDropdownStyle(acilirKonum(buttonRef.current, { en: 224, boy: satirlar.reduce((t, s) => t + (s.neden ? 72 : 40), 20), hiza: 'sag' }));
        }
        setIsOpen(!isOpen);
    };

    /** Menüde ok tuşlarıyla gezilir, Esc ile kapanır. */
    const handleKeys = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
            e.stopPropagation();
            setIsOpen(false);
            buttonRef.current?.focus();
            return;
        }
        const adim = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!adim) return;
        e.preventDefault();
        const satirlar = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
        satirlar[(satirlar.indexOf(document.activeElement as HTMLButtonElement) + adim + satirlar.length) % satirlar.length]?.focus();
    };
    useEffect(() => {
        if (isOpen) menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    }, [isOpen]);

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                aria-label="İşlemler"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                className={`flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary ${DUGME[gorunum]} ${className}`}
                onClick={handleOpen}
            >
                <MoreHorizontal size={20} />
            </button>

            {isOpen && createPortal(
                <div
                    ref={menuRef}
                    role="menu"
                    data-dropdown-id="action-menu"
                    onKeyDown={handleKeys}
                    className="w-56 p-1.5 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] bg-white ring-1 ring-black/5 z-[9999] animate-in fade-in zoom-in-95 duration-200 flex flex-col gap-0.5"
                    style={dropdownStyle}
                >
                    {satirlar.map(({ anahtar, ad, simge: Simge, ton, neden, bekle, onClick }, index) => {
                        const disabled = !!neden || bekle;
                        const renk = disabled ? { ...PASIF, satir: neden ? 'text-slate-500 cursor-not-allowed' : PASIF.satir } : TON[ton];
                        return (
                            <React.Fragment key={anahtar}>
                                {index > 0 && index === cizgi && <div className="h-px bg-slate-200 my-1 mx-2" />}
                                <button
                                    type="button" role="menuitem" disabled={disabled}
                                    onClick={e => { e.stopPropagation(); setIsOpen(false); onClick(); }}
                                    className={`group flex ${neden ? 'items-start' : 'items-center'} w-full text-left px-2.5 py-2 text-kart font-medium rounded-lg transition-all duration-200 focus:outline-none focus-visible:bg-slate-50 ${renk.satir}`}
                                >
                                    <span className={`p-1.5 rounded-md mr-2.5 transition-colors ${renk.simge}`}><Simge size={14} strokeWidth={2.5} /></span>
                                    <span>{ad}{neden && <span className="block text-xs font-normal text-slate-500">{neden}</span>}</span>
                                </button>
                            </React.Fragment>
                        );
                    })}
                </div>,
                document.body
            )}
        </>
    );
}
