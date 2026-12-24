'use client';

import { useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { LucideIcon, Menu, ShieldCheck, History, Settings, LogOut, BookOpen, Trash2, Home } from 'lucide-react';
import Link from 'next/link';
import Tooltip from '@/components/ui/Tooltip';
import { useAuth } from '@/context/AuthContext';
import NotificationDropdown from '@/components/NotificationDropdown';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import DropdownHeader from '@/components/ui/DropdownHeader';
import ThemeToggle from '@/components/ui/ThemeToggle';
import { modulBul, MODULLER, sayfaYetkisi } from '@/lib/navigation';

export interface ModuleHeaderProps {
    title: string;
    subtitle?: string;
    /** Sayfanın menüdeki simgesi */
    simge?: LucideIcon;
    onToggleSidebar?: () => void;
    /** Geniş ekranda menü kapalıyken modül adı üst çubukta görünür; dar ekranda hep görünür */
    menuKapali?: boolean;
    hideSidebarToggle?: boolean;
    hideLogout?: boolean;
}

export default function ModuleHeader({
    title,
    subtitle,
    simge: Simge = ShieldCheck,
    onToggleSidebar,
    menuKapali = false,
    hideSidebarToggle = false,
    hideLogout = false,
}: ModuleHeaderProps) {
    const pathname = usePathname();
    const { user, logout, yetkili } = useAuth();

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const settingsRef = useRef<HTMLDivElement>(null);
    useOnClickOutside(settingsRef, () => setIsSettingsOpen(false));

    const modul = modulBul(pathname || '');
    const baglanti = (sayfa: string) => {
        const yol = `/${modul}/${sayfa}`;
        return yol in MODULLER[modul].digerSayfalar && yetkili(...sayfaYetkisi(modul, yol)) ? { yol, ad: MODULLER[modul].digerSayfalar[yol].ad } : null;
    };
    const bilgiBankasi = baglanti('knowledge-base');
    const kayitlar = baglanti('logs');
    const geriDonusum = baglanti('trash');

    const roleLabel = user?.roleNames?.join(', ') || 'Rol verilmemiş';

    return (
        <header className="header bg-white border-b border-slate-200 gap-2">
            <div className="flex items-center min-w-0">
                {!hideSidebarToggle && (
                    <Tooltip content="Menüyü Aç/Kapat" position="bottom">
                        <button
                            onClick={onToggleSidebar}
                            className="mr-1 sm:mr-4 p-2 text-slate-600 hover:text-primary rounded-lg transition-colors"
                        >
                            <Menu size={24} />
                        </button>
                    </Tooltip>
                )}
                <div className="flex items-center gap-3 min-w-0">
                    <div className="hidden sm:flex w-10 h-10 shrink-0 bg-primary/10 rounded-lg items-center justify-center text-primary">
                        <Simge size={22} />
                    </div>
                    <div className="min-w-0">
                        <p className={`text-2xs font-semibold leading-none text-primary mb-0.5 ${menuKapali ? '' : 'lg:hidden'}`}>{MODULLER[modul].ad}</p>
                        <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight leading-tight truncate" id="page-title">
                            {String(title || '')}
                        </h1>
                        {subtitle && (
                            <p className="hidden lg:block text-xs text-slate-500 font-medium mt-0.5 truncate">{subtitle}</p>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-2 lg:gap-4 shrink-0">
                <Tooltip content="Modül Seçimi" position="bottom">
                    <Link
                        href="/"
                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                    >
                        <Home size={20} />
                    </Link>
                </Tooltip>

                {bilgiBankasi && (
                    <Tooltip content={bilgiBankasi.ad} position="bottom">
                        <Link
                            href={bilgiBankasi.yol}
                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                        >
                            <BookOpen size={20} />
                        </Link>
                    </Tooltip>
                )}

                <div className="w-px h-6 bg-slate-200 mx-2 hidden md:block"></div>

                <ThemeToggle />

                <NotificationDropdown textColor="text-slate-400" badgeRingColor="ring-white" />

                {user && (
                    <div className="flex items-center gap-0.5 sm:gap-3 sm:pl-4 sm:border-l border-slate-200">
                        <div className="text-right hidden md:block">
                            <p className="text-sm font-semibold text-slate-800 leading-none">
                                {String(user.displayName || '')}
                            </p>
                            <p className="text-xs text-slate-500 mt-1">{roleLabel}</p>
                        </div>

                        {(kayitlar || geriDonusum) && (
                            <div className="relative" ref={settingsRef}>
                                <Tooltip content="Kayıtlar ve Geri Dönüşüm" position="bottom">
                                    <button
                                        onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                                        className={`p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors ${isSettingsOpen ? 'bg-primary/5 text-primary' : 'bg-slate-50'}`}
                                    >
                                        <Settings size={18} />
                                    </button>
                                </Tooltip>

                                {isSettingsOpen && (
                                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        <DropdownHeader title="Kayıtlar" />
                                        <div className="p-2 space-y-1">
                                            {kayitlar && (
                                                <Link
                                                    href={kayitlar.yol}
                                                    onClick={() => setIsSettingsOpen(false)}
                                                    className="flex items-center gap-3 px-3 py-2 text-sm text-slate-700 hover:bg-primary/5 hover:text-primary rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-3 w-full">
                                                        <History size={16} className="text-slate-400 group-hover:text-primary transition-colors" />
                                                        <span>{kayitlar.ad}</span>
                                                    </div>
                                                </Link>
                                            )}
                                            {kayitlar && geriDonusum && <div className="h-px bg-slate-100 my-1"></div>}
                                            {geriDonusum && (
                                                <Link
                                                    href={geriDonusum.yol}
                                                    onClick={() => setIsSettingsOpen(false)}
                                                    className="flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-3 w-full">
                                                        <Trash2 size={16} className="text-red-400 group-hover:text-red-600 transition-colors" />
                                                        <span>{geriDonusum.ad}</span>
                                                    </div>
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {!hideLogout && (
                            <Tooltip content="Çıkış Yap" position="bottom">
                                <button
                                    onClick={logout}
                                    className="p-2 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition-colors"
                                >
                                    <LogOut size={20} />
                                </button>
                            </Tooltip>
                        )}
                    </div>
                )}
            </div>
        </header>
    );
}
