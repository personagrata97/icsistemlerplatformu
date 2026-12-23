'use client';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, LucideIcon } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import Button from '@/components/ui/Button';
import { useYetki } from '@/context/AuthContext';
import type { YetkiKodu } from '@/lib/permission-codes';

export type TableActionsItem = {
    label: string;
    icon?: LucideIcon | React.ReactNode;
    onClick: () => void;
    variant?: 'default' | 'danger' | 'success' | 'warning';
    disabled?: boolean;
    hidden?: boolean;
    /** Verilirse işlem yalnızca bu yetkilerden birine sahip kullanıcıya görünür. */
    yetki?: YetkiKodu | readonly YetkiKodu[];
    type?: never;
} | {
    type: 'divider';
    hidden?: boolean;
};

interface TableActionsProps {
    items: TableActionsItem[];
    buttonSize?: number;
    variant?: 'default' | 'ghost' | 'outline';
    className?: string;
}

export default function TableActions({ items, buttonSize = 20, variant = 'default', className = '' }: TableActionsProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
    const buttonRef = useRef<HTMLButtonElement>(null);

    const yetkili = useYetki();
    const acikOlanlar = (items || []).filter(item => !item.hidden && (item.type === 'divider' || !item.yetki || yetkili(...[item.yetki].flat())));
    const visibleItems = acikOlanlar.filter((item, i) => item.type !== 'divider' || acikOlanlar.slice(i + 1).some(sonraki => sonraki.type !== 'divider'));

    const getButtonClasses = () => {
        const base = "flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary rounded-full";
        if (variant === 'ghost') {
            return `${base} w-7 h-7 text-slate-400 hover:bg-slate-100 hover:text-slate-900 border-none shadow-none ${className}`;
        }
        if (variant === 'outline') {
            return `${base} w-8 h-8 text-slate-500 bg-white hover:bg-slate-50 border border-slate-200 shadow-xs ${className}`;
        }
        return `${base} w-8 h-8 text-slate-500 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 border border-transparent hover:border-slate-200 shadow-xs ${className}`;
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
            const estimatedHeight = (visibleItems.length || 0) * 40 + 20;
            const isTop = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

            setDropdownStyle({
                position: 'fixed',
                top: isTop ? 'auto' : rect.bottom + 4,
                bottom: isTop ? window.innerHeight - rect.top + 4 : 'auto',
                left: rect.right - 208,
            });
        }
        setIsOpen(!isOpen);
    };

    if (visibleItems.length === 0) return null;

    if (visibleItems.length === 1) {
        const item = visibleItems[0];
        if (item.type === 'divider') return null;
        
        const Icon: any = item.icon;
        
        if (variant === 'ghost') {
            return (
                <Tooltip content={item.label}>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (!item.disabled) item.onClick();
                        }}
                        disabled={item.disabled}
                        className={`hover:scale-110 transition-transform p-2 rounded-lg flex items-center justify-center ${
                            item.disabled ? 'text-slate-300 cursor-not-allowed' :
                            item.variant === 'danger' ? 'text-red-500 hover:bg-red-50' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                        } ${className}`}
                        type="button"
                    >
                        {Icon ? (React.isValidElement(Icon) ? Icon : <Icon size={18} />) : null}
                    </button>
                </Tooltip>
            );
        }

        return (
            <Button
                variant={item.variant === 'danger' ? 'danger' : 'secondary'}
                size="sm"
                disabled={item.disabled}
                onClick={(e) => {
                    e.stopPropagation();
                    if (!item.disabled) item.onClick();
                }}
                leftIcon={Icon ? (React.isValidElement(Icon) ? Icon : <Icon size={16} strokeWidth={2} />) : undefined}
                className={`shadow-xs hover:shadow-md transition-all whitespace-nowrap ${className}`}
            >
                {item.label}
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
                className={getButtonClasses()}
                onClick={handleOpen}
            >
                <MoreHorizontal size={buttonSize} />
            </button>

            {isOpen && typeof document !== 'undefined' && createPortal(
                <div
                    data-dropdown-id="action-menu"
                    className="w-52 p-1.5 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] bg-white ring-1 ring-black/5 z-[9999] animate-in fade-in zoom-in-95 duration-200"
                    style={dropdownStyle}
                >
                    <div className="flex flex-col gap-0.5">
                        {visibleItems.map((item, index) => {
                            if (item.type === 'divider') {
                                return <div key={index} className="h-px bg-slate-200 my-1 mx-2" />;
                            }
                            const Icon: any = item.icon;
                            let baseClasses = "text-slate-700 hover:bg-slate-50 hover:text-slate-900";
                            let iconContainerClasses = "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700 group-hover:shadow-xs";

                            if (item.variant === 'danger') {
                                baseClasses = "text-rose-600 hover:bg-rose-50 hover:text-rose-700";
                                iconContainerClasses = "bg-rose-100/50 text-rose-500 group-hover:bg-rose-100 group-hover:text-rose-600";
                            } else if (item.variant === 'success') {
                                baseClasses = "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800";
                                iconContainerClasses = "bg-emerald-100/50 text-emerald-500 group-hover:bg-emerald-100 group-hover:text-emerald-600";
                            } else if (item.variant === 'warning') {
                                baseClasses = "text-amber-700 hover:bg-amber-50 hover:text-amber-800";
                                iconContainerClasses = "bg-amber-100/50 text-amber-500 group-hover:bg-amber-100 group-hover:text-amber-600";
                            }

                            if (item.disabled) {
                                baseClasses = "text-slate-300 cursor-not-allowed";
                                iconContainerClasses = "bg-slate-50 text-slate-300";
                            }

                            return (
                                <button
                                    key={index}
                                    type="button"
                                    disabled={item.disabled}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (!item.disabled) {
                                            setIsOpen(false);
                                            item.onClick();
                                        }
                                    }}
                                    className={`group flex items-center w-full px-2.5 py-2 text-[13px] font-medium rounded-lg transition-all duration-200 ${baseClasses}`}
                                >
                                    {Icon && (
                                        <div className={`p-1.5 rounded-md mr-2.5 transition-colors ${iconContainerClasses}`}>
                                            {React.isValidElement(Icon) ? Icon : <Icon size={14} strokeWidth={2.5} />}
                                        </div>
                                    )}
                                    {item.label}
                                </button>
                            );
                        })}
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}

