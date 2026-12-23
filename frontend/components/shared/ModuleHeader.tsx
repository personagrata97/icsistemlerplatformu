'use client';

import { useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, ShieldCheck, History, Settings, LogOut, BookOpen, Trash2, Home } from 'lucide-react';
import Link from 'next/link';
import Tooltip from '@/components/ui/Tooltip';
import { useAuth } from '@/context/AuthContext';
import NotificationDropdown from '@/components/NotificationDropdown';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import DropdownHeader from '@/components/ui/DropdownHeader';
import ThemeToggle from '@/components/ui/ThemeToggle';

export const PLATFORM_ROLE_LABELS: Record<string, string> = {
    'ADMIN': 'Sistem Yöneticisi',
    'SUPER_ADMIN': 'Sistem Yöneticisi',
    'SYSTEM_ADMIN': 'Sistem Yöneticisi',
    'AUDIT_ADMIN': 'Teftiş Yöneticisi',
    'AUDIT_MANAGER': 'Teftiş Kurulu Müdürü',
    'AUDIT_SUPERVISOR': 'Gözetim Sorumlusu',
    'AUDIT_INSPECTOR': 'Müfettiş',
    'AUDIT_UNIT': 'Birim Kullanıcısı',
    'AUDIT_VIEWER': 'Denetim İzleyicisi',
    'CONTROL_ADMIN': 'İç Kontrol Yöneticisi',
    'CONTROL_MANAGER': 'İç Kontrol ve Uyum Müdürü',
    'CONTROL_OFFICER': 'İç Kontrol Uzmanı',
    'CONTROL_USER': 'İç Kontrol Personeli',
    'CONTROL_VIEWER': 'İç Kontrol İzleyicisi',
    'COMPLIANCE_ADMIN': 'İç Kontrol ve Uyum Yöneticisi',
    'COMPLIANCE_OFFICER': 'Uyum Görevlisi',
    'SANCTION_ADMIN': 'Yaptırım Tarama Yöneticisi',
    'SANCTION_MANAGER': 'Uyum Birimi Yöneticisi',
    'SANCTION_OFFICER': 'Uyum Uzmanı',
    'RISK_ADMIN': 'Risk Yönetimi Yöneticisi',
    'RISK_MANAGER': 'Risk Yönetimi Müdürü',
    'RISK_EXPERT': 'Risk Uzmanı',
    'RISK_ANALYST': 'Risk Analisti',
    'RISK_VIEWER': 'Risk İzleyicisi',
    'UNIT_MANAGER': 'Birim Yöneticisi',
    'UNIT_USER': 'Birim Kullanıcısı',
    'EXECUTIVE': 'Üst Yönetim',
    'BOARD': 'Yönetim Kurulu',
};

export function getRoleDisplayName(role?: string): string {
    if (!role) return 'Kullanıcı';
    return PLATFORM_ROLE_LABELS[role] || role.replace(/^(AUDIT|CONTROL|RISK|SANCTION)_/, '').replace(/_/g, ' ');
}

export interface ModuleHeaderProps {
    title: string;
    subtitle?: string;
    onToggleSidebar?: () => void;
    hideSidebarToggle?: boolean;
    hideLogout?: boolean;
}

export default function ModuleHeader({
    title,
    subtitle,
    onToggleSidebar,
    hideSidebarToggle = false,
    hideLogout = false,
}: ModuleHeaderProps) {
    const pathname = usePathname();
    const { user, logout } = useAuth();

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const settingsRef = useRef<HTMLDivElement>(null);
    useOnClickOutside(settingsRef, () => setIsSettingsOpen(false));

    const currentModule = pathname?.startsWith('/control')
        ? 'control'
        : pathname?.startsWith('/risk')
        ? 'risk'
        : pathname?.startsWith('/sanction')
        ? 'sanction'
        : pathname?.startsWith('/settings') || pathname?.startsWith('/admin')
        ? 'settings'
        : pathname?.startsWith('/portal')
        ? 'portal'
        : 'audit';

    const hasModuleKnowledgeBase = ['audit', 'control', 'risk'].includes(currentModule);
    const hasModuleSystemMenu = ['audit', 'control', 'risk'].includes(currentModule);

    const primaryRole = user?.roles?.[0];
    const roleLabel = getRoleDisplayName(typeof primaryRole === 'string' ? primaryRole : (primaryRole as any)?.code);

    return (
        <header className="header bg-white border-b border-gray-200 gap-2">
            <div className="flex items-center min-w-0">
                {!hideSidebarToggle && (
                    <Tooltip content="Menüyü Aç/Kapat" position="bottom">
                        <button
                            onClick={onToggleSidebar}
                            className="mr-1 sm:mr-4 p-2 text-gray-600 hover:text-primary rounded-lg transition-colors"
                        >
                            <Menu size={24} />
                        </button>
                    </Tooltip>
                )}
                <div className="flex items-center gap-3 min-w-0">
                    <div className="hidden sm:flex w-10 h-10 shrink-0 bg-primary/10 rounded-lg items-center justify-center text-primary">
                        <ShieldCheck size={24} strokeWidth={2.5} />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-base sm:text-xl font-bold text-gray-900 tracking-tight leading-tight truncate" id="page-title">
                            {String(title || '')}
                        </h1>
                        {subtitle && (
                            <p className="hidden lg:block text-xs text-gray-500 font-medium mt-0.5 truncate">{subtitle}</p>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-2 lg:gap-4 shrink-0">
                <Tooltip content="Modül Seçimi" position="bottom">
                    <Link
                        href="/"
                        className="p-2 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                    >
                        <Home size={20} />
                    </Link>
                </Tooltip>

                {hasModuleKnowledgeBase && (
                    <Tooltip content="Bilgi Bankası" position="bottom">
                        <Link
                            href={`/${currentModule}/knowledge-base`}
                            className="p-2 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                        >
                            <BookOpen size={20} />
                        </Link>
                    </Tooltip>
                )}

                <div className="w-px h-6 bg-gray-200 mx-2 hidden md:block"></div>

                <ThemeToggle />

                <NotificationDropdown textColor="text-gray-400" badgeRingColor="ring-white" />

                {user && (
                    <div className="flex items-center gap-0.5 sm:gap-3 sm:pl-4 sm:border-l border-gray-200">
                        <div className="text-right hidden md:block">
                            <p className="text-sm font-semibold text-gray-800 leading-none">
                                {String(user.displayName || '')}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">{roleLabel}</p>
                        </div>

                        {hasModuleSystemMenu && (
                            <div className="relative" ref={settingsRef}>
                                <Tooltip content="Kayıtlar ve Geri Dönüşüm" position="bottom">
                                    <button
                                        onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                                        className={`p-2 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors ${isSettingsOpen ? 'bg-primary/5 text-primary' : 'bg-gray-50'}`}
                                    >
                                        <Settings size={18} />
                                    </button>
                                </Tooltip>

                                {isSettingsOpen && (
                                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        <DropdownHeader title="Kayıtlar" />
                                        <div className="p-2 space-y-1">
                                            <Link
                                                href={`/${currentModule}/logs`}
                                                onClick={() => setIsSettingsOpen(false)}
                                                className="flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-primary/5 hover:text-primary rounded-lg transition-colors group"
                                            >
                                                <div className="flex items-center gap-3 w-full">
                                                    <History size={16} className="text-gray-400 group-hover:text-primary transition-colors" />
                                                    <span>İşlem Kayıtları</span>
                                                </div>
                                            </Link>
                                            <div className="h-px bg-gray-100 my-1"></div>
                                            <Link
                                                href={`/${currentModule}/trash`}
                                                onClick={() => setIsSettingsOpen(false)}
                                                className="flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                                            >
                                                <div className="flex items-center gap-3 w-full">
                                                    <Trash2 size={16} className="text-red-400 group-hover:text-red-600 transition-colors" />
                                                    <span>Geri Dönüşüm Kutusu</span>
                                                </div>
                                            </Link>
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
