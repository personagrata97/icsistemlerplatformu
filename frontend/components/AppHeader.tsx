'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Shield, BookOpen } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ORG } from '@/lib/org-config';
import NotificationDropdown from './NotificationDropdown';
import Tooltip from '@/components/ui/Tooltip';
import { getRoleDisplayName } from '@/components/shared/ModuleHeader';
import ThemeToggle from '@/components/ui/ThemeToggle';

export default function AppHeader() {
    const { user, hasRole, logout } = useAuth();
    const pathname = usePathname();

    const currentModule = pathname?.startsWith('/control')
        ? 'control'
        : pathname?.startsWith('/risk')
        ? 'risk'
        : pathname?.startsWith('/sanction')
        ? 'sanction'
        : pathname?.startsWith('/audit')
        ? 'audit'
        : 'platform';

    const subtitleByModule: Record<string, string> = {
        audit: ORG.departmentName,
        control: 'İç Kontrol ve Uyum Müdürlüğü',
        risk: 'Risk Yönetimi Müdürlüğü',
        sanction: 'İç Kontrol ve Uyum Müdürlüğü - Uyum Birimi',
        platform: ORG.companyName,
    };

    const canSeeKb =
        (currentModule === 'audit' && (hasRole('ADMIN') || hasRole('AUDIT_ADMIN') || hasRole('AUDIT_MANAGER') || hasRole('AUDIT_SUPERVISOR') || hasRole('AUDIT_INSPECTOR'))) ||
        (currentModule === 'control' && (hasRole('ADMIN') || hasRole('CONTROL_ADMIN') || hasRole('CONTROL_MANAGER') || hasRole('CONTROL_OFFICER') || hasRole('COMPLIANCE_ADMIN'))) ||
        (currentModule === 'risk' && (hasRole('ADMIN') || hasRole('RISK_ADMIN') || hasRole('RISK_MANAGER') || hasRole('RISK_EXPERT') || hasRole('RISK_ANALYST')));

    const primaryRole = user?.roles?.[0];
    const roleLabel = getRoleDisplayName(typeof primaryRole === 'string' ? primaryRole : (primaryRole as any)?.code);

    return (
        <header className="app-header">
            <div className="flex items-center gap-4">
                <Link href="/" className="flex items-center gap-3 group">
                    <div className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center text-white group-hover:bg-primary transition-colors">
                        <Shield size={24} strokeWidth={2.5} />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight leading-none text-white">{ORG.platformName}</h1>
                        <p className="text-xs text-gray-400 font-medium mt-0.5">{subtitleByModule[currentModule]}</p>
                    </div>
                </Link>
            </div>

            <div className="flex items-center gap-8">
                <nav className="hidden md:flex items-center gap-1">
                    {canSeeKb && (
                        <Tooltip content="Bilgi Bankası" position="bottom">
                            <Link
                                href={`/${currentModule}/knowledge-base`}
                                className={`p-2 rounded-lg flex items-center gap-2 transition-colors ${pathname?.includes('knowledge-base') ? 'bg-white/20 text-white' : 'text-gray-300 hover:bg-white/10'}`}
                            >
                                <BookOpen size={18} />
                                <span className="text-sm font-medium">Mevzuat</span>
                            </Link>
                        </Tooltip>
                    )}
                </nav>

                <div className="w-px h-8 bg-gray-700 mx-2 hidden md:block"></div>

                <div className="flex items-center gap-3">
                    <ThemeToggle variant="dark-bar" />
                    <NotificationDropdown textColor="text-gray-300" badgeRingColor="ring-[#0b1120]" />

                    {user && (
                        <div className="flex items-center gap-3 pl-2 sm:pl-4 border-l border-gray-700">
                            <div className="text-right hidden sm:block">
                                <p className="text-sm font-semibold text-white leading-none">{user.displayName}</p>
                                <p className="text-xs text-gray-400 mt-1">{roleLabel}</p>
                            </div>

                            <Tooltip content="Çıkış Yap" position="bottom">
                                <button onClick={logout} className="p-2 text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-lg transition-colors">
                                    <LogOut size={20} />
                                </button>
                            </Tooltip>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
