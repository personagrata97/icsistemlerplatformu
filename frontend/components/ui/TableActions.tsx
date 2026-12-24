'use client';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import Button from '@/components/ui/Button';
import { useYetki } from '@/context/AuthContext';
import type { YetkiKodu } from '@/lib/permission-codes';
import { ISLEMLER, islemSirasi, type IslemKodu, type IslemTonu } from '@/lib/islemler';

/** Adı, simgesi, rengi ve menüdeki yeri işlem sözlüğünden gelir. */
export interface TableActionsItem {
    islem: IslemKodu;
    onClick: () => void;
    disabled?: boolean;
    hidden?: boolean;
    /** Verilirse işlem yalnızca bu yetkilerden birine sahip kullanıcıya görünür. */
    yetki?: YetkiKodu | readonly YetkiKodu[];
}

interface TableActionsProps {
    items: TableActionsItem[];
    /** ghost: kart ve listelerdeki çerçevesiz görünüm */
    variant?: 'default' | 'ghost';
    className?: string;
}

const TON: Record<IslemTonu, { satir: string; simge: string }> = {
    default: { satir: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900', simge: 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700 group-hover:shadow-xs' },
    success: { satir: 'text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800', simge: 'bg-emerald-100/50 text-emerald-500 group-hover:bg-emerald-100 group-hover:text-emerald-600' },
    warning: { satir: 'text-amber-700 hover:bg-amber-50 hover:text-amber-800', simge: 'bg-amber-100/50 text-amber-500 group-hover:bg-amber-100 group-hover:text-amber-600' },
    danger: { satir: 'text-rose-600 hover:bg-rose-50 hover:text-rose-700', simge: 'bg-rose-100/50 text-rose-500 group-hover:bg-rose-100 group-hover:text-rose-600' },
};
const PASIF = { satir: 'text-slate-300 cursor-not-allowed', simge: 'bg-slate-50 text-slate-300' };

export default function TableActions({ items, variant = 'default', className = '' }: TableActionsProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const yetkili = useYetki();
    const visibleItems = items
        .filter(item => !item.hidden && (!item.yetki || yetkili(...[item.yetki].flat())))
        .sort((a, b) => islemSirasi(a.islem) - islemSirasi(b.islem));
    const kaldirmaBasi = visibleItems.findIndex(item => islemSirasi(item.islem) >= islemSirasi('geriYukle'));

    const calistir = (item: TableActionsItem) => (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsOpen(false);
        item.onClick();
    };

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
            const rect = buttonRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            const estimatedHeight = visibleItems.length * 40 + 20;
            const isTop = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

            setDropdownStyle({
                position: 'fixed',
                top: isTop ? 'auto' : rect.bottom + 4,
                bottom: isTop ? window.innerHeight - rect.top + 4 : 'auto',
                left: Math.max(8, rect.right - 224),
            });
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

    if (visibleItems.length === 0) return null;

    if (visibleItems.length === 1) {
        const [item] = visibleItems;
        const { ad, simge: Simge, ton } = ISLEMLER[item.islem];
        if (variant === 'ghost') {
            return (
                <Tooltip content={ad}>
                    <button type="button" aria-label={ad} disabled={item.disabled} onClick={calistir(item)} className={`p-2 rounded-lg flex items-center justify-center transition-colors ${item.disabled ? PASIF.satir : TON[ton].satir} ${className}`}>
                        <Simge size={18} />
                    </button>
                </Tooltip>
            );
        }
        return (
            <Button variant="secondary" size="sm" disabled={item.disabled} onClick={calistir(item)} leftIcon={<Simge size={16} />} className={`whitespace-nowrap ${ton === 'danger' ? '!text-rose-600' : ''} ${className}`}>
                {ad}
            </Button>
        );
    }

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                aria-label="İşlemler"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                className={`flex items-center justify-center transition-all rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary ${variant === 'ghost'
                    ? 'w-7 h-7 text-slate-400 hover:bg-slate-100 hover:text-slate-900'
                    : 'w-8 h-8 text-slate-500 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 border border-transparent hover:border-slate-200 shadow-xs'} ${className}`}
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
                    {visibleItems.map((item, index) => {
                        const { ad, simge: Simge, ton } = ISLEMLER[item.islem];
                        const renk = item.disabled ? PASIF : TON[ton];
                        return (
                            <React.Fragment key={item.islem}>
                                {index > 0 && index === kaldirmaBasi && <div className="h-px bg-slate-200 my-1 mx-2" />}
                                <button type="button" role="menuitem" disabled={item.disabled} onClick={calistir(item)} className={`group flex items-center w-full text-left px-2.5 py-2 text-[13px] font-medium rounded-lg transition-all duration-200 focus:outline-none focus-visible:bg-slate-50 ${renk.satir}`}>
                                    <span className={`p-1.5 rounded-md mr-2.5 transition-colors ${renk.simge}`}><Simge size={14} strokeWidth={2.5} /></span>
                                    {ad}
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
