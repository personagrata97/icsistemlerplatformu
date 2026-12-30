'use client';

import { usePathname } from 'next/navigation';
import { ArrowLeft, LucideIcon, Menu, ShieldCheck, BookOpen, Home } from 'lucide-react';
import Link from 'next/link';
import Tooltip from '@/components/ui/Tooltip';
import { useAuth } from '@/context/AuthContext';
import NotificationDropdown from '@/components/NotificationDropdown';
import KullaniciMenusu from './KullaniciMenusu';
import { useModulAdi } from '@/lib/birim-ekrani';
import { isUnitOnlyUser } from '@/lib/unit-routing';
import { useOncekiAdres } from '@/lib/gezinti';
import { modulBul, MODULLER, sayfaBul, sayfaYetkisi, ustSayfa } from '@/lib/navigation';

export interface ModuleHeaderProps {
    title: string;
    subtitle?: string;
    /** Sayfanın menüdeki simgesi */
    simge?: LucideIcon;
    onToggleSidebar?: () => void;
    /** Modül adı menünün başında yazar. Menü kapalıyken ve dar ekranda sayfa açıklamasının başına geçer. */
    menuKapali?: boolean;
    hideSidebarToggle?: boolean;
}

export default function ModuleHeader({
    title,
    subtitle,
    simge: Simge = ShieldCheck,
    onToggleSidebar,
    menuKapali = false,
    hideSidebarToggle = false,
}: ModuleHeaderProps) {
    const pathname = usePathname();
    const { user, yetkili } = useAuth();

    const modul = modulBul(pathname || '');
    const modulAdi = useModulAdi(modul);
    const baglanti = (sayfa: string) => {
        const yol = `/${modul}/${sayfa}`;
        return yol in MODULLER[modul].digerSayfalar && yetkili(...sayfaYetkisi(modul, yol)) ? { yol, ad: MODULLER[modul].digerSayfalar[yol].ad } : null;
    };
    const bilgiBankasi = baglanti('knowledge-base');

    // Kayıt sayfasında kullanıcı geldiği ekrana döner; bağlantıyla doğrudan açtıysa kaydın listesine gider.
    const onceki = useOncekiAdres();
    const ust = ustSayfa(pathname || '');
    const geri = ust && (onceki && onceki.split('/').length > 1 && onceki !== '/' && sayfaBul(onceki) ? onceki : ust);

    return (
        <header className="header bg-white border-b border-slate-200 gap-2">
            <div className="flex items-center min-w-0">
                {!hideSidebarToggle && (
                    <Tooltip content="Menüyü Aç/Kapat" position="bottom">
                        <button
                            onClick={onToggleSidebar}
                            className="p-2 sm:mr-4 text-slate-600 hover:text-primary rounded-lg transition-colors"
                        >
                            <Menu size={24} />
                        </button>
                    </Tooltip>
                )}
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    {geri ? (
                        <Tooltip content={`${sayfaBul(geri)?.ad} sayfasına dön`} position="bottom">
                            <Link href={geri} aria-label="Geri" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border sm:h-10 sm:w-10 border-slate-200 bg-white text-slate-600 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary">
                                <ArrowLeft size={20} />
                            </Link>
                        </Tooltip>
                    ) : (
                        <div className="hidden sm:flex w-10 h-10 shrink-0 bg-primary/10 rounded-lg items-center justify-center text-primary">
                            <Simge size={22} />
                        </div>
                    )}
                    <div className="min-w-0">
                        <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight leading-tight truncate" id="page-title">
                            {String(title || '')}
                        </h1>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                            <span className={`font-semibold text-slate-700 ${menuKapali ? '' : 'lg:hidden'}`}>{modulAdi}</span>
                            {subtitle && <span className="hidden lg:inline">{menuKapali && ' · '}{subtitle}</span>}
                        </p>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-2 lg:gap-4 shrink-0">
                {/* Birim çalışanının geçebileceği başka modül yoktur. */}
                {user && !isUnitOnlyUser(user.permissions) && (
                    <Tooltip content="Modül Seçimi" position="bottom">
                        <Link
                            href="/"
                            className={`rounded-lg p-2 text-slate-400 transition-colors hover:bg-primary/5 hover:text-primary ${geri ? 'max-sm:hidden' : ''}`}
                        >
                            <Home size={20} />
                        </Link>
                    </Tooltip>
                )}

                {bilgiBankasi && (
                    <Tooltip content={bilgiBankasi.ad} position="bottom">
                        <Link
                            href={bilgiBankasi.yol}
                            className="hidden p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors sm:block"
                        >
                            <BookOpen size={20} />
                        </Link>
                    </Tooltip>
                )}

                <NotificationDropdown textColor="text-slate-400" badgeRingColor="ring-white" />

                <div className="mx-1 hidden h-6 w-px bg-slate-200 md:block" />

                <KullaniciMenusu />
            </div>
        </header>
    );
}
