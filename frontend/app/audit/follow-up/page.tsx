'use client';
import RefreshButton from '@/components/ui/RefreshButton';
import PageHeader from '@/components/ui/PageHeader';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import FormTextarea from '@/components/ui/FormTextarea';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import DurationText from '@/components/ui/DurationText';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import CodeBadge from '@/components/ui/CodeBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ConfirmModal from '@/components/ConfirmModal';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import LoadingState from '@/components/ui/LoadingState';
import { CheckCircle2, Clock, AlertTriangle, FileCheck, ShieldCheck, Download, List, FileSignature, RefreshCw, ExternalLink } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/audit-utils';
import { auditApi } from '@/lib/audit-api';

function FollowUpPageContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedAction, setSelectedAction] = useState<any>(null);
    const [rejectionNote, setRejectionNote] = useState('');
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const [actions, setActions] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);

    const fetchActions = async () => {
        setLoading(true);
        try {
            const data = await auditApi.getFollowUpActions({ page, pageSize: 20 });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setActions(items);
            setTotalItems(data?.total ?? items.length);
        } catch (error) {
            console.error('Aksiyonlar çekilemedi:', error);
            showToast(getUserErrorMessage(error, 'Aksiyon takibi verileri yüklenemedi.'), 'error');
            setActions([]);
            setTotalItems(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchActions();
    }, [page]);

    const handleApproveClosing = async () => {
        if (!selectedAction) return;
        setSubmitting(true);
        try {
            const evidence = selectedAction.evidences && selectedAction.evidences[0];
            if (evidence && evidence.id) {
                await auditApi.approveFollowUpEvidence(evidence.id, { onayDurumu: 'ONAYLANDI' });
            } else {
                await auditApi.updateFollowUpStatus(selectedAction.id, 'TAMAMLANDI');
            }
            showToast('Aksiyon kanıtı onaylandı ve bulgu kapatıldı.', 'success');
            setIsConfirmOpen(false);
            setSelectedAction(null);
            setRejectionNote('');
            await fetchActions();
        } catch (error) {
            console.error('Onaylama hatası:', error);
            showToast(getUserErrorMessage(error, 'Aksiyon kanıtı onaylanırken hata oluştu.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRejectEvidence = async () => {
        if (!selectedAction) return;
        const evidence = selectedAction.evidences && selectedAction.evidences[0];
        if (!evidence || !evidence.id) {
            showToast('Reddedilecek kanıt belgesi bulunamadı.', 'warning');
            return;
        }
        if (!rejectionNote.trim()) {
            showToast('Lütfen revizyon veya red gerekçesini giriniz.', 'warning');
            return;
        }
        setSubmitting(true);
        try {
            await auditApi.approveFollowUpEvidence(evidence.id, { onayDurumu: 'REDDEDILDI', redGerekce: rejectionNote.trim() });
            showToast('Kanıt reddedildi ve revizyon talebi birime iletildi.', 'info');
            setSelectedAction(null);
            setRejectionNote('');
            await fetchActions();
        } catch (error) {
            console.error('Red hatası:', error);
            showToast(getUserErrorMessage(error, 'İşlem sırasında hata oluştu.'), 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const filteredFollowUps = actions.filter((item: any) => {
        if (statusFilter.length > 0) {
            const isOverdue = new Date(item.terminTarihi) < new Date() && item.durum !== 'TAMAMLANDI' && item.durum !== 'KAPATILDI';
            const matches = statusFilter.some((f) => (f === 'GECIKMIS' ? isOverdue : item.durum === f));
            if (!matches) return false;
        }

        const konu = item.aksiyonTanimi || item.finding?.title || '';
        const id = item.id || '';
        const birim = item.sorumlu?.department || item.finding?.department || '';
        const sorumlu = item.sorumlu?.displayName || '';
        const query = searchTerm.toLocaleLowerCase('tr-TR');

        return !query ||
            konu.toLocaleLowerCase('tr-TR').includes(query) ||
            id.toLocaleLowerCase('tr-TR').includes(query) ||
            birim.toLocaleLowerCase('tr-TR').includes(query) ||
            sorumlu.toLocaleLowerCase('tr-TR').includes(query);
    });

    const navTabs = [
        { id: '/audit/findings', label: 'Tüm Bulgular', icon: List },
        { id: '/audit/conciliation', label: 'Tebliğ ve Mutabakat', icon: FileSignature },
        { id: '/audit/follow-up', label: 'Aksiyon Takip', icon: Clock }
    ];

    const pendingEvidences = actions.filter((a: any) => a.durum === 'KANIT_BEKLENIYOR' || (a.evidences && a.evidences.some((e: any) => e.onayDurumu === 'BEKLEMEDE'))).length;
    const completedActions = actions.filter((a: any) => a.durum === 'TAMAMLANDI' || a.durum === 'KAPATILDI').length;
    const overdueActions = actions.filter((a: any) => new Date(a.terminTarihi) < new Date() && a.durum !== 'TAMAMLANDI' && a.durum !== 'KAPATILDI').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Aksiyon Takip ve Doğrulama" subtitle="Kesinleşmiş bulguların aksiyon vadeleri, kanıt incelemeleri ve kapanış doğrulamaları." />
            {/* Top Navigation Tabs */}
            <div className="mb-6">
                <PageToolbar
                    noSearch={true}
                    leftActions={
                        <SegmentedTabs
                            tabs={navTabs}
                            activeTab="/audit/follow-up"
                            onChange={(id) => router.push(id)}
                        />
                    }
                />
            </div>

            {/* StatCards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Takip Edilen Aksiyonlar"
                    value={actions.length}
                    icon={Clock}
                    color="blue"
                    infoTooltip="Saha çalışması tamamlanıp aksiyon takibine alınan toplam bulgu aksiyonu sayısı."
                    active={statusFilter.length === 0}
                    onClick={() => setStatusFilter([])}
                />
                <StatCard
                    title="Onay Bekleyen Kanıtlar"
                    value={pendingEvidences}
                    icon={FileCheck}
                    color="amber"
                    infoTooltip="Birim tarafından tamamlanıp müfettiş doğrulamasına sunulan kanıtlar."
                    active={statusFilter.length === 1 && statusFilter[0] === 'KANIT_BEKLENIYOR'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'KANIT_BEKLENIYOR' ? [] : ['KANIT_BEKLENIYOR'])}
                />
                <StatCard
                    title="Gecikmiş Aksiyonlar"
                    value={overdueActions}
                    icon={AlertTriangle}
                    color="red"
                    infoTooltip="Termin süresi aşıldığı halde kapanışı tamamlanmayan aksiyonlar."
                    active={statusFilter.length === 1 && statusFilter[0] === 'GECIKMIS'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'GECIKMIS' ? [] : ['GECIKMIS'])}
                />
                <StatCard
                    title="Kapanan Aksiyonlar"
                    value={completedActions}
                    icon={CheckCircle2}
                    color="emerald"
                    infoTooltip="Müfettiş doğrulamasıyla kapatılan toplam aksiyon sayısı."
                    active={statusFilter.length === 1 && statusFilter[0] === 'TAMAMLANDI'}
                    onClick={() => setStatusFilter(statusFilter.length === 1 && statusFilter[0] === 'TAMAMLANDI' ? [] : ['TAMAMLANDI'])}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Aksiyon kodu, birim veya konu ara..."
                searchValue={searchTerm}
                onSearchChange={setSearchTerm}
                filters={
                    <DataFilterPanel
                        data={actions}
                        onClear={() => { setStatusFilter([]); setSearchTerm(''); }}
                        fields={[
                            {
                                id: 'durum',
                                label: 'Durum',
                                accessor: 'durum',
                                value: statusFilter,
                                onChange: setStatusFilter,
                                baseOptions: [
                                    { value: 'ACIK', label: 'Açık' },
                                    { value: 'KANIT_BEKLENIYOR', label: 'Kanıt Bekleniyor' },
                                    { value: 'GECIKMIS', label: 'Gecikmiş Aksiyonlar' },
                                    { value: 'TAMAMLANDI', label: 'Tamamlandı' },
                                ],
                                labelMap: {
                                    ACIK: 'Açık',
                                    KANIT_BEKLENIYOR: 'Kanıt Bekleniyor',
                                    GECIKMIS: 'Gecikmiş Aksiyonlar',
                                    TAMAMLANDI: 'Tamamlandı',
                                },
                            },
                        ]}
                    />
                }
                rightActions={
                    <RefreshButton onClick={fetchActions} />
                }
            />

            {loading ? (
                <LoadingState message="Aksiyon takip verileri yükleniyor..." />
            ) : (
                <DataTable
                    columns={[
                        {
                            key: 'id',
                            header: 'Aksiyon Kodu',
                            width: '160px',
                            render: (item: any) => <CodeBadge code={item.id} />
                        },
                        {
                            key: 'konu',
                            header: 'Aksiyon Adı ve Birim',
                            sortable: true,
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-gray-900 text-sm">{item.aksiyonTanimi || item.finding?.title}</div>
                                    <div className="text-xs text-gray-500 mt-1">
                                        Bulgu: {item.finding?.code || item.findingId} • Sorumlu: {item.sorumlu?.displayName || 'Belirtilmemiş'}
                                    </div>
                                </div>
                            )
                        },
                        {
                            key: 'terminTarihi',
                            header: 'Termin Tarihi',
                            width: '160px',
                            render: (item: any) => {
                                const termin = new Date(item.terminTarihi);
                                const diffDays = Math.ceil((termin.getTime() - new Date().getTime()) / (1000 * 3600 * 24));
                                const isDone = item.durum === 'TAMAMLANDI' || item.durum === 'KAPATILDI';
                                return (
                                    <div className="text-xs text-gray-700 tabular-nums">
                                        <div>{formatDate(item.terminTarihi)}</div>
                                        <div className="mt-0.5">
                                            {isDone ? (
                                                <span className="text-[10px] font-bold text-emerald-700">Tamamlandı</span>
                                            ) : (
                                                <DurationText days={diffDays} mode="remaining" />
                                            )}
                                        </div>
                                    </div>
                                );
                            }
                        },
                        {
                            key: 'durum',
                            header: 'Durum',
                            width: '180px',
                            render: (item: any) => <StatusBadge value={item.durum} type="status" />
                        },
                        {
                            key: 'actions',
                            header: 'Kanıt İncele',
                            width: '150px',
                            align: 'center',
                            render: (item: any) => (
                                <Button size="sm" variant="secondary" onClick={() => { setSelectedAction(item); setRejectionNote(''); }}>
                                    İncele ve Kapat
                                </Button>
                            )
                        }
                    ]}
                    data={filteredFollowUps}
                    searchTerm={searchTerm}
                    onClearFilters={() => { setSearchTerm(''); setStatusFilter([]); }}
                    rowKey="id"
                    paginated={true}
                    manualPagination={true}
                    currentPage={page}
                    totalItems={totalItems}
                    onPageChange={setPage}
                    itemsPerPage={20}
                />
            )}

            {selectedAction && (
                <Modal
                    isOpen={!!selectedAction}
                    onClose={() => { setSelectedAction(null); setRejectionNote(''); }}
                    title={`Aksiyon Kanıt İnceleme ve Kapanış - ${selectedAction.id}`}
                    size="md"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button variant="secondary" onClick={handleRejectEvidence} isLoading={submitting}>
                                Revizyon İste
                            </Button>
                            <Button variant="primary" leftIcon={<ShieldCheck size={16} />} onClick={() => setIsConfirmOpen(true)}>
                                Kanıtı Onayla ve Bulguyu Kapat
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs text-gray-700">
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start justify-between gap-3">
                            <div className="space-y-1">
                                <div className="font-bold text-gray-900 text-sm">{selectedAction.aksiyonTanimi || selectedAction.finding?.title}</div>
                                <div><strong>Sorumlu:</strong> {selectedAction.sorumlu?.displayName || 'Belirtilmemiş'}</div>
                                <div><strong>Termin Tarihi:</strong> {formatDate(selectedAction.terminTarihi)}</div>
                            </div>
                            {selectedAction.findingId && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    leftIcon={<ExternalLink size={13} />}
                                    onClick={() => router.push(`/audit/findings/${selectedAction.findingId}`)}
                                >
                                    Bulguya Git
                                </Button>
                            )}
                        </div>

                        {selectedAction.evidences && selectedAction.evidences.length > 0 ? (
                            <div className="space-y-2">
                                <div className="font-bold text-gray-800">Yüklenen Kanıtlar ({selectedAction.evidences.length}):</div>
                                {selectedAction.evidences.map((ev: any) => (
                                    <div key={ev.id} className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <FileCheck size={18} className="text-emerald-700" />
                                            <div>
                                                <span className="tabular-nums text-gray-800 font-bold block">{ev.dosyaAdi}</span>
                                                {ev.aciklama && <span className="text-[10px] text-gray-500">{ev.aciklama}</span>}
                                            </div>
                                        </div>
                                        <StatusBadge value={ev.onayDurumu} type="status" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl">
                                Henüz kanıt belgesi yüklenmemiştir. Aksiyon takibi devam etmektedir.
                            </div>
                        )}

                        <div className="space-y-1">
                            <FormTextarea label="Revizyon / Değerlendirme Notu:"
                                rows={3}
                                placeholder="Revizyon talep edilecekse eksik görülen hususları belirtiniz..."
                                value={rejectionNote}
                                onChange={(e) => setRejectionNote(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleApproveClosing}
                title="Bulguyu Kapatmayı Onayla"
                message="Aksiyon kanıtı yeterli görülerek bulgu kapatılacaktır. Bu işlem veritabanına ve denetim izine kalıcı olarak kaydedilir. Onaylıyor musunuz?"
                confirmText="Evet, Bulguyu Kapat"
                variant="primary"
                isLoading={submitting}
            />
        </div>
    );
}

import RequireRole from '@/components/auth/RequireRole';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function FollowUpPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'AUDIT_ADMIN', 'AUDIT_MANAGER', 'AUDIT_LEAD', 'AUDITOR', 'SUPER_ADMIN']}>
            <Suspense fallback={<LoadingState message="Aksiyon Takip Yükleniyor..." />}>
                <FollowUpPageContent />
            </Suspense>
        </RequireRole>
    );
}
