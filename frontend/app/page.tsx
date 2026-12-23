'use client';
import Link from 'next/link';
import { Shield, FileText, ScanLine, ArrowRight, Settings, LogOut, Sliders, LucideIcon } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import EmptyState from '@/components/ui/EmptyState';
import { TERMS } from '@/lib/terminology';
import { gorunenMenu, ModulKodu, MODULLER } from '@/lib/navigation';
import { getRoleDisplayName } from '@/components/shared/ModuleHeader';
import ThemeToggle from '@/components/ui/ThemeToggle';

const KARTLAR: { modul: ModulKodu; aciklama: string; simge: LucideIcon; renk: { cerceve: string; simge: string; yazi: string } }[] = [
    {
        modul: 'audit', aciklama: TERMS.auditModuleDescription, simge: FileText,
        renk: { cerceve: 'hover:border-[#009c45]', simge: 'bg-[#009c45]/10 text-[#009c45] group-hover:bg-[#009c45]', yazi: 'text-[#009c45]' },
    },
    {
        modul: 'control', aciklama: TERMS.controlModuleDescription, simge: Sliders,
        renk: { cerceve: 'hover:border-blue-600', simge: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600', yazi: 'text-blue-600' },
    },
    {
        modul: 'risk', aciklama: TERMS.riskModuleDescription, simge: Shield,
        renk: { cerceve: 'hover:border-red-600', simge: 'bg-red-50 text-red-600 group-hover:bg-red-600', yazi: 'text-red-600' },
    },
    {
        modul: 'sanction', aciklama: TERMS.sanctionModuleDescription, simge: ScanLine,
        renk: { cerceve: 'hover:border-indigo-700', simge: 'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-700', yazi: 'text-indigo-700' },
    },
    {
        modul: 'settings', aciklama: TERMS.adminModuleDescription, simge: Settings,
        renk: { cerceve: 'hover:border-gray-600', simge: 'bg-gray-100 text-gray-600 group-hover:bg-gray-600', yazi: 'text-gray-600' },
    },
];

export default function Home() {
    const { user, isLoading, logout, hasRole, hasPermission } = useAuth();

    if (isLoading || !user) {
        return (
            <div className="min-h-screen bg-slate-50/60 flex items-center justify-center">
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    const kartlar = KARTLAR
        .map(k => ({ ...k, adres: gorunenMenu(k.modul, hasRole, hasPermission)[0]?.ogeler[0].href }))
        .filter(k => k.adres);

    const handleLogout = () => {
        logout();
    };

    return (
        <div className="min-h-screen bg-slate-50/60 font-sans text-slate-800">
            {/* Top Bar with Logout */}
            <header className="h-[64px] bg-white border-b border-gray-200/80 pr-8 flex justify-between items-center shrink-0 shadow-xs">
                <div className="w-[260px] flex items-center justify-center shrink-0">
                    <img
                        src="/logo.png"
                        alt="Emlak Katılım"
                        className="h-10 w-auto object-contain mix-blend-multiply transition-transform hover:scale-105"
                    />
                </div>
                <div className="flex items-center gap-4">
                    <ThemeToggle />
                    <div className="text-right hidden md:block">
                        <div className="text-sm font-bold text-slate-900">{user?.displayName || user?.username}</div>
                        <div className="text-xs text-slate-500 font-medium">{getRoleDisplayName(typeof user?.roles?.[0] === 'string' ? user.roles[0] : (user?.roles?.[0] as any)?.code)}</div>
                    </div>
                    <Tooltip content="Çıkış Yap">
                        <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            aria-label="Çıkış Yap"
                            onClick={handleLogout}
                            className="h-10 w-10 !p-0 ml-4 !text-rose-600 hover:!text-rose-700 !bg-rose-50/60 hover:!bg-rose-100/80 border border-rose-200/60 rounded-xl !shadow-xs"
                        >
                            <LogOut size={20} />
                        </Button>
                    </Tooltip>
                </div>
            </header>

            <div className="max-w-6xl mx-auto pt-6 px-4 pb-6">
                <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-1.5">
                    Hoş Geldiniz, {user?.displayName || user?.username || 'Kullanıcı'}
                </h1>
                <p className="text-slate-600 font-medium mb-6">
                    Pharos İç Sistemler Platformu
                </p>

                {kartlar.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
                        {kartlar.map(({ modul, aciklama, simge: Simge, adres, renk }) => (
                            <Link
                                key={modul}
                                href={adres}
                                className={`bg-white rounded-2xl shadow-xs border border-slate-200 p-7 transition-all hover:shadow-lg group flex flex-col h-full ${renk.cerceve}`}
                            >
                                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 group-hover:text-white transition-all duration-300 ${renk.simge}`}>
                                    <Simge size={28} />
                                </div>
                                <h2 className="text-xl font-bold text-slate-900 mb-2.5 tracking-tight">{MODULLER[modul].ad}</h2>
                                <p className="text-slate-600 text-sm mb-5 leading-relaxed">{aciklama}</p>
                                <span className={`inline-flex items-center font-bold group-hover:gap-2 transition-all text-sm mt-auto pt-3 ${renk.yazi}`}>
                                    Modülü Aç <ArrowRight size={18} className="ml-1" />
                                </span>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <EmptyState title="Açabileceğiniz bir modül yok" description="Yetki tanımlanması için sistem yöneticinize başvurun." />
                )}
            </div>
        </div>
    );
}
