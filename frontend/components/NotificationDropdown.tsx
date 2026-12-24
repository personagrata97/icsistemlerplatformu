'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Bell, Check, AlertTriangle, Info } from 'lucide-react';
import useOnClickOutside from '@/hooks/useOnClickOutside';
import { useRouter, usePathname } from 'next/navigation';
import DropdownHeader from './ui/DropdownHeader';
import LoadingState from './ui/LoadingState';
import Tooltip from './ui/Tooltip';
import { auditApi } from '@/lib/audit-api';
import { formatDateTime } from '@/lib/audit-utils';

interface Notification {
    id: string;
    title: string;
    description: string;
    type: 'success' | 'warning' | 'info' | 'error';
    createdAt: string;
    isRead: boolean;
    link?: string;
}

interface NotificationDropdownProps {
    textColor?: string;
    badgeRingColor?: string;
}

export default function NotificationDropdown({
    textColor = 'text-slate-400',
    badgeRingColor = 'ring-white'
}: NotificationDropdownProps) {
    const router = useRouter();
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const [showAllInDropdown, setShowAllInDropdown] = useState(false);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useOnClickOutside(dropdownRef, () => setIsOpen(false));

    const getModuleFromPath = (path: string) => {
        if (path.startsWith('/audit')) return 'audit';
        if (path.startsWith('/control')) return 'control';
        if (path.startsWith('/risk')) return 'risk';
        if (path.startsWith('/sanction')) return 'sanction';
        return undefined;
    };

    const loadUnreadCountOnly = async () => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        try {
            const currentModule = getModuleFromPath(pathname);
            const params = currentModule ? { module: currentModule } : {};
            const unreadRes = await auditApi.getUnreadNotificationCount(params);
            setUnreadCount(unreadRes?.count || 0);
        } catch {
            // Arka plan sayacı sessizce atlanır
        }
    };

    const loadNotifications = async () => {
        setLoading(true);
        try {
            const currentModule = getModuleFromPath(pathname);
            const params = currentModule ? { module: currentModule } : {};
            const [data, unreadRes] = await Promise.all([
                auditApi.getNotifications(params),
                auditApi.getUnreadNotificationCount(params),
            ]);
            setNotifications(Array.isArray(data) ? data : (data?.items || []));
            setUnreadCount(unreadRes?.count || 0);
        } catch (error) {
            console.error('Bildirimler yüklenemedi:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadUnreadCountOnly();
        const interval = setInterval(loadUnreadCountOnly, 60000);
        const onVisibility = () => {
            if (document.visibilityState === 'visible') {
                loadUnreadCountOnly();
            }
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [pathname]);

    useEffect(() => {
        if (isOpen) {
            loadNotifications();
        }
    }, [isOpen, pathname]);

    const markAllAsRead = async () => {
        try {
            const currentModule = getModuleFromPath(pathname);
            const params = currentModule ? { module: currentModule } : {};
            await auditApi.markAllNotificationsAsRead(params);
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch (error) {
            console.error('Tümü okundu işaretlenemedi', error);
        }
    };

    const markAsRead = async (id: string) => {
        try {
            await auditApi.markNotificationAsRead(id);
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (error) {
            console.error('Okundu işaretlenemedi', error);
        }
    };

    const notificationsPageRoute = pathname?.startsWith('/control')
        ? '/control/notifications'
        : pathname?.startsWith('/risk')
        ? '/risk/notifications'
        : pathname?.startsWith('/sanction')
        ? '/sanction/notifications'
        : pathname?.startsWith('/audit')
        ? '/audit/notifications'
        : null;

    const handleNotificationClick = (notification: Notification) => {
        if (!notification.isRead) {
            markAsRead(notification.id);
        }
        if (notification.link) {
            setIsOpen(false);
            router.push(notification.link);
        } else if (notificationsPageRoute) {
            setIsOpen(false);
            router.push(notificationsPageRoute);
        }
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'success': return <Check size={16} className="text-emerald-500" />;
            case 'warning': return <AlertTriangle size={16} className="text-amber-500" />;
            case 'info': return <Info size={16} className="text-blue-500" />;
            default: return <Info size={16} className="text-slate-500" />;
        }
    };

    const displayNotifications = showAllInDropdown ? notifications : notifications.slice(0, 5);

    return (
        <div className="relative" ref={dropdownRef}>
            <Tooltip content="Bildirimler" position="bottom" disabled={isOpen}>
                <button
                    type="button"
                    aria-label="Bildirimler"
                    onClick={() => setIsOpen(prev => !prev)}
                    className={`p-2 ${textColor} hover:text-primary hover:bg-primary/5 rounded-lg transition-colors relative`}
                >
                    <Bell size={20} />
                    {unreadCount > 0 && (
                        <span className={`absolute -right-0.5 -top-0.5 min-w-4 h-4 px-1 bg-red-500 text-white text-2xs font-bold rounded-full ring-2 ${badgeRingColor} flex items-center justify-center tabular-nums`}>
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </button>
            </Tooltip>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    <DropdownHeader title="Bildirimler">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); markAllAsRead(); }}
                            disabled={unreadCount === 0}
                            className={`text-xs font-semibold px-2 py-0.5 rounded transition-colors ${unreadCount === 0 ? 'text-slate-400 opacity-50 cursor-not-allowed' : 'text-primary hover:bg-primary/5'}`}
                        >
                            Tümünü Okundu İşaretle
                        </button>
                    </DropdownHeader>

                    <div className="max-h-[400px] overflow-y-auto">
                        {loading && notifications.length === 0 ? (
                            <div className="py-6">
                                <LoadingState message="Bildirimler yükleniyor..." />
                            </div>
                        ) : displayNotifications.length > 0 ? (
                            <div className="divide-y divide-slate-100">
                                {displayNotifications.map(notification => (
                                    <div
                                        key={notification.id}
                                        onClick={() => handleNotificationClick(notification)}
                                        className={`p-4 hover:bg-slate-50 cursor-pointer transition-colors flex gap-3 ${!notification.isRead ? 'bg-blue-50/10' : ''}`}
                                    >
                                        <div className="mt-1 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-white border border-slate-100 shadow-sm">
                                            {getIcon(notification.type || 'info')}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between items-start gap-2 mb-1">
                                                <h4 className={`text-sm ${!notification.isRead ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                                                    {String(notification.title || '')}
                                                </h4>
                                                <span className="text-2xs text-slate-400 whitespace-nowrap tabular-nums">
                                                    {notification.createdAt ? formatDateTime(notification.createdAt) : ''}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                                                {String(notification.description || '')}
                                            </p>
                                        </div>
                                        {!notification.isRead && (
                                            <div className="mt-2 w-2 h-2 bg-primary rounded-full shrink-0"></div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-12 text-center">
                                <Bell size={40} className="mx-auto text-slate-200 mb-3" />
                                <p className="text-slate-400 text-sm">Hiç bildiriminiz yok</p>
                            </div>
                        )}
                    </div>

                    {(notificationsPageRoute || notifications.length > 5) && (
                        <div className="bg-slate-50 border-t border-slate-100">
                            {notificationsPageRoute ? (
                                <Link
                                    href={notificationsPageRoute}
                                    onClick={() => setIsOpen(false)}
                                    className="block w-full py-2.5 px-4 text-xs font-semibold text-primary hover:bg-primary/5 transition-colors text-center"
                                >
                                    Tüm Bildirimleri Gör
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowAllInDropdown((prev) => !prev)}
                                    className="block w-full py-2.5 px-4 text-xs font-semibold text-primary hover:bg-primary/5 transition-colors text-center"
                                >
                                    {showAllInDropdown ? 'Daha Az Göster' : `Tüm Bildirimleri Göster (${notifications.length})`}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
