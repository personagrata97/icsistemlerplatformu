'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Check, AlertTriangle, Info, CheckCheck } from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import Button from '@/components/ui/Button';
import LoadingState from '@/components/ui/LoadingState';
import { NoResultsState } from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import { formatDateTime } from '@/lib/audit-utils';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface ModuleNotificationItem {
    id: string;
    title: string;
    description: string;
    type: 'success' | 'warning' | 'info' | 'error';
    createdAt: string;
    isRead: boolean;
    category?: string;
    link?: string;
}

interface ModuleNotificationsPageProps {
    module: 'audit' | 'control' | 'risk' | 'sanction';
    title: string;
    subtitle: string;
    onHeaderSync?: (title: string, subtitle: string) => void;
}

const ITEMS_PER_PAGE = 15;

export default function ModuleNotificationsPage({
    module,
    title,
    subtitle,
    onHeaderSync,
}: ModuleNotificationsPageProps) {
    const router = useRouter();
    const { showToast } = useToast();
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [notifications, setNotifications] = useState<ModuleNotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        onHeaderSync?.(title, subtitle);
    }, [title, subtitle, onHeaderSync]);

    const loadData = useCallback(async (showSpinner = true) => {
        if (showSpinner) setLoading(true);
        try {
            const data = await auditApi.getNotifications({ module });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setNotifications(items);
        } catch (error: any) {
            showToast(error?.message || 'Bildirimler yüklenemedi', 'error');
            setNotifications([]);
        } finally {
            setLoading(false);
        }
    }, [module, showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const markAllAsRead = async () => {
        try {
            await auditApi.markAllNotificationsAsRead({ module });
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            showToast('Tüm bildirimler okundu olarak işaretlendi', 'success');
        } catch (error) {
            showToast(getUserErrorMessage(error, 'Toplu okundu işaretleme başarısız'), 'error');
        }
    };

    const handleNotificationClick = async (notification: ModuleNotificationItem) => {
        if (!notification.isRead) {
            try {
                await auditApi.markNotificationAsRead(notification.id);
                setNotifications((prev) =>
                    prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
                );
                if (!notification.link) {
                    showToast('Bildirim okundu olarak işaretlendi', 'info');
                }
            } catch {
                // Navigasyonu engelleme
            }
        }
        if (notification.link) {
            router.push(notification.link);
        } else if (notification.isRead) {
            showToast('Bu bildirime bağlı ek bir detay sayfası bulunmuyor.', 'info');
        }
    };

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    const warningCount = notifications.filter((n) => n.type === 'warning' || n.type === 'error').length;
    const successCount = notifications.filter((n) => n.type === 'success').length;

    const filteredNotifications = notifications.filter((n) => {
        const matchesFilter = filter === 'all' || (filter === 'unread' && !n.isRead);
        const q = searchQuery.toLocaleLowerCase('tr-TR');
        const matchesSearch =
            !q ||
            String(n.title || '').toLocaleLowerCase('tr-TR').includes(q) ||
            String(n.description || '').toLocaleLowerCase('tr-TR').includes(q);
        return matchesFilter && matchesSearch;
    });

    const paginatedNotifications = filteredNotifications.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [filter, searchQuery]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'success':
                return <Check size={20} className="text-emerald-500" />;
            case 'warning':
                return <AlertTriangle size={20} className="text-amber-500" />;
            case 'error':
                return <AlertTriangle size={20} className="text-rose-500" />;
            case 'info':
                return <Info size={20} className="text-blue-500" />;
            default:
                return <Info size={20} className="text-gray-500" />;
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <PageHeader title={title} subtitle={subtitle} />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Bildirim" value={notifications.length} icon={Bell} color="blue" />
                <StatCard title="Okunmamış" value={unreadCount} icon={AlertTriangle} color="amber" />
                <StatCard title="Uyarı & Kritik" value={warningCount} icon={AlertTriangle} color="rose" />
                <StatCard title="Tamamlanan İşlemler" value={successCount} icon={Check} color="emerald" />
            </div>

            <div>
                <SegmentedTabs
                    tabs={[
                        { id: 'all', label: 'Tüm Bildirimler', icon: Bell },
                        { id: 'unread', label: `Okunmamış (${unreadCount})`, icon: AlertTriangle },
                    ]}
                    activeTab={filter}
                    onChange={(id) => setFilter(id as 'all' | 'unread')}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Bildirimlerde ara..."
                searchValue={searchQuery}
                onSearchChange={setSearchQuery}
                onRefresh={() => loadData(false)}
                rightActions={
                    <Button
                        onClick={markAllAsRead}
                        variant="secondary"
                        disabled={unreadCount === 0}
                        leftIcon={<CheckCheck size={16} />}
                    >
                        Tümünü Okundu İşaretle
                    </Button>
                }
            />

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden min-h-[360px] flex flex-col">
                {loading ? (
                    <div className="flex-1 flex items-center justify-center p-12">
                        <LoadingState message="Bildirimler yükleniyor..." className="bg-transparent" />
                    </div>
                ) : filteredNotifications.length > 0 ? (
                    <>
                        <div className="divide-y divide-gray-100 flex-1">
                            {paginatedNotifications.map((n) => (
                                <div
                                    key={n.id}
                                    onClick={() => handleNotificationClick(n)}
                                    className={`p-4 flex flex-col sm:flex-row gap-3 hover:bg-gray-50 transition-colors group relative cursor-pointer ${
                                        !n.isRead ? 'bg-primary/[0.02]' : ''
                                    }`}
                                >
                                    <div
                                        className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border shadow-sm transition-transform group-hover:scale-105 mt-1 ${
                                            !n.isRead ? 'bg-white border-primary/20' : 'bg-gray-50 border-gray-100'
                                        }`}
                                    >
                                        {getIcon(n.type)}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex justify-between items-start gap-2 mb-1">
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <h3
                                                    className={`text-sm ${
                                                        !n.isRead ? 'font-bold text-gray-900' : 'font-semibold text-gray-700'
                                                    }`}
                                                >
                                                    {String(n.title || '')}
                                                </h3>
                                                {n.category && (
                                                    <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[10px] font-semibold rounded">
                                                        {String(n.category)}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-xs text-gray-400 font-medium whitespace-nowrap">
                                                {n.createdAt ? formatDateTime(n.createdAt) : ''}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-600 leading-relaxed max-w-3xl pr-4">
                                            {String(n.description || '')}
                                        </p>
                                    </div>
                                    {!n.isRead && (
                                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
                                    )}
                                </div>
                            ))}
                        </div>

                        <Pagination
                            currentPage={currentPage}
                            totalItems={filteredNotifications.length}
                            itemsPerPage={ITEMS_PER_PAGE}
                            onPageChange={setCurrentPage}
                            itemUnit="bildirim"
                        />
                    </>
                ) : (
                    <div className="flex-1 flex items-center justify-center py-12">
                        <NoResultsState
                            searchTerm={searchQuery}
                            onClear={() => {
                                setFilter('all');
                                setSearchQuery('');
                            }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
