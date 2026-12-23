'use client';
import { formatDate } from '@/lib/format-utils';

import React, { useState, useEffect, useCallback } from 'react';
import PageHeader from '@/components/ui/PageHeader';
import StatCard from '@/components/ui/StatCard';
import PageToolbar from '@/components/ui/PageToolbar';
import CustomSelect from '@/components/ui/CustomSelect';
import StatusBadge from '@/components/ui/StatusBadge';
import DashboardWidget from '@/components/ui/DashboardWidget';
import DashboardListItem from '@/components/ui/DashboardListItem';
import EntityIcon from '@/components/ui/EntityIcon';
import { DateDisplay } from '@/components/ui/DateDisplay';
import ActionCards from '@/components/ui/ActionCards';
import { AlertTriangle, CheckCircle, ClipboardCheck, Clock, FileText, RotateCcw } from 'lucide-react';
import LoadingState from '@/components/ui/LoadingState';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import { useRouter } from 'next/navigation';

function formatNowTr(): string {
    return new Date().toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function PharosControlDashboardContent() {
    const router = useRouter();
    const { showToast } = useToast();
    const [selectedYear, setSelectedYear] = useState('Tümü');
    const [lastUpdate, setLastUpdate] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<any>(null);
    const [tests, setTests] = useState<any[]>([]);
    const [deficiencies, setDeficiencies] = useState<any[]>([]);
    const [assessments, setAssessments] = useState<any[]>([]);

    const availableYears = [
        { value: 'Tümü', label: 'Tüm Yıllar' },
        { value: '2026', label: '2026' },
        { value: '2025', label: '2025' },
        { value: '2024', label: '2024' },
    ];

    const loadData = useCallback(async (showSuccessToast = false) => {
        setLoading(true);
        try {
            const [statsRes, testsRes, defsRes, saRes] = await Promise.all([
                controlApi.getStats().catch(() => null),
                controlApi.getTests(undefined, { page: 1, pageSize: 200 }).catch(() => ({ items: [] })),
                controlApi.getDeficiencies({ page: 1, pageSize: 200 }).catch(() => ({ items: [] })),
                controlApi.getSelfAssessments(undefined, { page: 1, pageSize: 200 }).catch(() => ({ items: [] })),
            ]);
            setStats(statsRes);
            setTests(Array.isArray(testsRes) ? testsRes : (testsRes?.items || []));
            setDeficiencies(Array.isArray(defsRes) ? defsRes : (defsRes?.items || []));
            setAssessments(Array.isArray(saRes) ? saRes : (saRes?.items || []));
            setLastUpdate(formatNowTr());
            if (showSuccessToast) {
                showToast('İç Kontrol verileri veritabanından güncellendi.', 'success');
            }
        } catch (err: any) {
            showToast(err?.message || 'İç Kontrol verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData(false);
    }, [loadData]);

    const matchesYear = (dateVal?: string) => {
        if (selectedYear === 'Tümü') return true;
        if (!dateVal) return false;
        return new Date(dateVal).getFullYear().toString() === selectedYear;
    };

    const yearTests = tests.filter((t) => matchesYear(t.testDate || t.created_at));
    const yearDefs = deficiencies.filter((d) => matchesYear(d.created_at || d.dueDate));
    const yearAssessments = assessments.filter((a) => matchesYear(a.created_at) || (a.period && String(a.period).startsWith(selectedYear)));

    const openDefs = yearDefs.filter((d) => !['Kapalı', 'Kapatıldı', 'İptal'].includes(d.status));
    const now = new Date();
    const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);

    const pendingApprovals = yearAssessments.filter((a) => !a.verificationResult || a.verificationResult === 'BEKLEMEDE').length;
    const pendingNotifications = openDefs.filter((d) => ['Taslak', 'Açık', 'Uzlaşıldı'].includes(d.status)).length;
    const pendingVerification = openDefs.filter((d) => Array.isArray(d.evidences) && d.evidences.some((e: any) => e.approvalStatus === 'BEKLEMEDE')).length;
    const pendingRevisions = openDefs.filter((d) => ['Uyuşmazlık', 'Üst Yönetim Değerlendirmesinde'].includes(d.status)).length;
    const overdueActionsCount = openDefs.filter((d) => d.dueDate && new Date(d.dueDate) < now).length;
    const dueSoonActionsCount = openDefs.filter((d) => d.dueDate && new Date(d.dueDate) >= now && new Date(d.dueDate) <= in15Days).length;

    const effectiveTestsCount = yearTests.filter((t) => t.result === 'ETKIN' || t.result === 'Etkin').length;
    const effectivenessRate = yearTests.length > 0
        ? Math.round((effectiveTestsCount / yearTests.length) * 100)
        : Math.round(Number(stats?.effectivenessRate || 0));

    const verifiedSaCount = yearAssessments.filter((a) => a.verificationResult === 'Onaylandı').length;
    const rcsaRate = yearAssessments.length > 0
        ? Math.round((verifiedSaCount / yearAssessments.length) * 100)
        : Math.round(Number(stats?.selfAssessmentCompletion || 0));

    const criticalCount = openDefs.filter((d) => d.severity === 'Kritik').length;
    const highCount = openDefs.filter((d) => d.severity === 'Yüksek').length;
    const mediumCount = openDefs.filter((d) => d.severity === 'Orta').length;
    const lowCount = openDefs.filter((d) => d.severity === 'Düşük').length;
    const openTotal = openDefs.length;
    const pct = (n: number) => (openTotal > 0 ? Math.round((n / openTotal) * 100) : 0);

    const recentTests = yearTests.slice(0, 5);
    const recentDeficiencies = openDefs.slice(0, 5);

    if (loading && !stats && tests.length === 0) {
        return <LoadingState message="İç Kontrol ana paneli yükleniyor..." />;
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Ana Panel"
                subtitle="İç Kontrol ve Uyum Müdürlüğü genel performans göstergeleri, kontrol etkinliği ve canlı aksiyon takibi"
            />
            <PageToolbar
                noSearch={true}
                onRefresh={() => loadData(true)}
                leftActions={
                    <div>
                        <p className="text-sm text-gray-500 font-medium">
                            {lastUpdate ? `Son güncelleme: ${lastUpdate}` : 'Canlı veritabanı bağlantısı'}
                        </p>
                    </div>
                }
                filters={
                    <div className="w-[160px]">
                        <CustomSelect
                            value={selectedYear}
                            onChange={(val) => setSelectedYear(val as string)}
                            options={availableYears}
                        />
                    </div>
                }
            />

            {/* 1. SATIR: Acil Aksiyonlar */}
            <DashboardWidget widgetType="actions" variant="transparent">
                <ActionCards kartlar={[
                    { ad: 'Kontrol Testleri', aciklama: 'Seçilen dönemde yapılan kontrol testleri', sayi: yearTests.length, yol: '/control/testing', renk: 'gri', Ikon: ClipboardCheck },
                    { ad: 'Uzlaşılamayan Eksiklikler', aciklama: 'Uyuşmazlıkta ya da üst yönetim değerlendirmesinde', sayi: pendingRevisions, yol: '/control/deficiencies', renk: 'kirmizi', Ikon: RotateCcw },
                    { ad: 'Bekleyen Öz Değerlendirmeler', aciklama: 'İç kontrol incelemesi bekleyen birim formları', sayi: pendingApprovals, yol: '/control/rcsa', renk: 'mavi', Ikon: Clock },
                    { ad: 'Aksiyon Bekleyen Eksiklikler', aciklama: 'Birimin aksiyonu başlatması beklenen eksiklikler', sayi: pendingNotifications, yol: '/control/deficiencies', renk: 'mor', Ikon: FileText },
                    {
                        ad: 'Aksiyon Takibi', sayi: overdueActionsCount + dueSoonActionsCount, yol: '/control/deficiencies', renk: overdueActionsCount ? 'kirmizi' : 'turuncu', Ikon: AlertTriangle,
                        vurgu: overdueActionsCount ? `${overdueActionsCount} Geciken` : undefined,
                        aciklama: dueSoonActionsCount ? `${dueSoonActionsCount} eksikliğin vadesi 15 gün içinde` : overdueActionsCount ? '' : 'Geciken ya da vadesi yaklaşan aksiyon yok',
                    },
                    { ad: 'Doğrulama Bekleyenler', aciklama: 'Birimin gönderdiği kanıtı incelenecek eksiklikler', sayi: pendingVerification, yol: '/control/deficiencies', renk: 'yesil', Ikon: CheckCircle },
                ]} />
            </DashboardWidget>

            {/* 2. SATIR: Performans & KPI Metrikleri */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <DashboardWidget widgetType="metrics" className="lg:col-span-2">
                    <div className="grid grid-cols-2 gap-4 h-[calc(100%-3rem)]">
                        <StatCard
                            title="Kontrol Etkinlik Oranı"
                            value={`%${effectivenessRate}`}
                            color="green"
                            infoTooltip="Yapılan testler sonucunda tasarımı ve işletimi etkin bulunan kontrollerin oranı."
                        />
                        <StatCard
                            title="KÖD Doğrulama Oranı"
                            value={`%${rcsaRate}`}
                            color="blue"
                            infoTooltip="İş birimlerinin tamamladığı ve İç Kontrol tarafından doğrulanan RCSA oranı."
                        />
                        <StatCard
                            title="Toplam Kontrol Testi"
                            value={yearTests.length}
                            color="orange"
                            infoTooltip="Seçili dönem içinde yürütülen toplam saha ve otomatik kontrol testi sayısı."
                        />
                        <StatCard
                            title="Kritik & Yüksek Eksiklik"
                            value={criticalCount + highCount}
                            color="purple"
                            infoTooltip="Aksiyon takibi devam eden kritik ve yüksek seviyeli açık kontrol eksiklikleri."
                        />
                    </div>
                </DashboardWidget>

                {/* Risk & Öncelik Dağılım Widget'ı (Kurumsal Risk Renk Paleti: Kritik=Bordo, Yüksek=Kırmızı, Orta=Turuncu, Düşük=Sarı) */}
                <DashboardWidget
                    widgetType="risk"
                    infoTooltip="Tespit edilen açık kontrol eksikliklerinin önem derecesine göre dağılımı"
                >
                    <div className="space-y-4">
                        {[
                            { label: 'Kritik Önem', count: criticalCount, colorClass: 'bg-rose-900', percent: pct(criticalCount) },
                            { label: 'Yüksek Önem', count: highCount, colorClass: 'bg-red-600', percent: pct(highCount) },
                            { label: 'Orta Önem', count: mediumCount, colorClass: 'bg-orange-500', percent: pct(mediumCount) },
                            { label: 'Düşük Önem', count: lowCount, colorClass: 'bg-yellow-500', percent: pct(lowCount) },
                        ].map((item) => (
                            <div
                                key={item.label}
                                className="cursor-pointer hover:bg-slate-50 p-1.5 -mx-1 rounded transition-colors"
                                onClick={() => router.push('/control/deficiencies')}
                            >
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-slate-600 font-medium">{item.label}</span>
                                    <span className="font-bold tabular-nums text-slate-900">{item.count}</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2">
                                    <div
                                        className={`h-2 rounded-full transition-all duration-500 ${item.colorClass}`}
                                        style={{ width: `${item.percent}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-6 pt-4 border-t flex justify-between items-center text-sm">
                        <span className="text-slate-500 font-medium">Toplam Açık Eksiklik</span>
                        <span className="font-bold text-lg tabular-nums text-slate-900">{openTotal}</span>
                    </div>
                </DashboardWidget>
            </div>

            {/* 3. SATIR: Son Kontrol Testleri & Aksiyon Listeleri */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <DashboardWidget
                    title="Son Kontrol Testleri"
                    subtitle="İç Kontrol ekibi tarafından yürütülen son etkinlik testleri"
                    widgetType="audits"
                    actionHref="/control/testing"
                    actionLabel="Tüm Testlere Git"
                >
                    {recentTests.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">Seçili dönem için kayıtlı kontrol testi bulunmuyor.</p>
                    ) : recentTests.map((t) => (
                        <DashboardListItem
                            key={t.id}
                            icon={<EntityIcon type="AUDIT" variant="solid" size={16} />}
                            title={t.control?.title || 'Kontrol Testi'}
                            subtitle={
                                <span className="text-xs text-slate-500 tabular-nums">
                                    Kod: {t.control?.code || '-'} • Tarih: {formatDate(t.testDate)}
                                </span>
                            }
                            rightContent={<StatusBadge value={t.result === 'ETKIN' ? 'Etkin' : t.result === 'KISMEN_ETKIN' ? 'Kısmen Etkin' : 'Etkin Değil'} type="status" />}
                        />
                    ))}
                </DashboardWidget>

                <DashboardWidget
                    title="Aksiyondaki Kontrol Eksiklikleri"
                    subtitle="Düzeltici aksiyon planı yürürlükte olan açık kayıtlar"
                    widgetType="findings"
                    actionHref="/control/deficiencies"
                    actionLabel="Tüm Eksikliklere Git"
                >
                    {recentDeficiencies.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">Açık kontrol eksikliği bulunmuyor.</p>
                    ) : recentDeficiencies.map((d) => (
                        <DashboardListItem
                            key={d.id}
                            href="/control/deficiencies"
                            code={d.code || d.id.slice(0, 8)}
                            title={d.title}
                            subtitle={<span className="text-xs text-slate-500">Hedef Termin: {d.dueDate ? <DateDisplay date={d.dueDate} /> : '-'}</span>}
                            status={d.status}
                        />
                    ))}
                </DashboardWidget>
            </div>
        </div>
    );
}

export default function PharosControlDashboard() {
    return (
        <PharosControlDashboardContent />
    );
}
