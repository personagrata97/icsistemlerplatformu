'use client';
import UnitBadge from '@/components/ui/UnitBadge';
import PageHeader from '@/components/ui/PageHeader';
import RequireRole from '@/components/auth/RequireRole';
import React, { useState, useEffect, useCallback } from 'react';
import PageToolbar from '@/components/ui/PageToolbar';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import DashboardWidget from '@/components/ui/DashboardWidget';
import DashboardListItem from '@/components/ui/DashboardListItem';
import LoadingState from '@/components/ui/LoadingState';
import {
    Target, Shield, Users, BarChart3, CheckCircle2, AlertTriangle, Clock,
    Activity, TrendingUp, Layers, ShieldCheck, AlertOctagon, FileBarChart, Award
} from 'lucide-react';
import { RISK_PALETTE, normalizeRiskLevel } from '@/lib/risk-colors';
import { useToast } from '@/components/Toast';
import { controlApi } from '@/lib/control-api';
import useUrlTab from '@/hooks/useUrlTab';

const formatTrNow = () => new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function ControlExecutiveDashboardContent() {
    const { showToast } = useToast();
    const [activeTab, setActiveTab] = useUrlTab(['overview', 'team', 'quality'] as const, 'overview');
    const [selectedYear, setSelectedYear] = useState('Tümü');
    const [lastUpdate, setLastUpdate] = useState<string>('');
    const [loading, setLoading] = useState(true);

    const [stats, setStats] = useState<any>({});
    const [inventory, setInventory] = useState<any[]>([]);
    const [tests, setTests] = useState<any[]>([]);
    const [deficiencies, setDeficiencies] = useState<any[]>([]);
    const [assessments, setAssessments] = useState<any[]>([]);
    const [staff, setStaff] = useState<any[]>([]);

    const availableYears = [
        { value: 'Tümü', label: 'Tüm Yıllar' },
        { value: String(new Date().getFullYear()), label: String(new Date().getFullYear()) },
        { value: String(new Date().getFullYear() - 1), label: String(new Date().getFullYear() - 1) },
    ];

    const loadAll = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const [st, inv, tst, def, sa, stf] = await Promise.all([
                controlApi.getStats().catch(() => ({})),
                controlApi.getInventory({ page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
                controlApi.getTests(undefined, { page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
                controlApi.getDeficiencies({ page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
                controlApi.getSelfAssessments(undefined, { page: 1, pageSize: 500 }).catch(() => ({ items: [] })),
                controlApi.getStaff().catch(() => []),
            ]);
            setStats(st || {});
            setInventory(inv?.items || (Array.isArray(inv) ? inv : []));
            setTests(tst?.items || (Array.isArray(tst) ? tst : []));
            setDeficiencies(def?.items || (Array.isArray(def) ? def : []));
            setAssessments(sa?.items || (Array.isArray(sa) ? sa : []));
            const rawStaff = Array.isArray(stf) ? stf : (stf?.items || []);
            setStaff(rawStaff);
            setLastUpdate(formatTrNow());
        } catch (err: any) {
            showToast(err?.message || 'Yönetici paneli verileri yüklenemedi.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const filterYear = (items: any[], field = 'created_at') => {
        if (selectedYear === 'Tümü') return items;
        return items.filter((item) => {
            const raw = item[field] || item.testDate || item.createdAt;
            if (!raw) return true;
            return String(new Date(raw).getFullYear()) === selectedYear;
        });
    };

    const yTests = filterYear(tests, 'testDate');
    const yDefs = filterYear(deficiencies, 'created_at');
    const yAssessments = filterYear(assessments, 'created_at');

    const totalControls = inventory.length || stats.totalControls || 0;
    const totalTests = selectedYear === 'Tümü' ? (yTests.length || stats.totalTests || 0) : yTests.length;
    const openDefs = yDefs.filter((d) => !['Kapalı', 'Kapatıldı', 'Tamamlandı'].includes(d.status || '')).length;

    const effectiveTests = yTests.filter((t) => String(t.result || '').toLocaleUpperCase('tr-TR').includes('ETKİN') && !String(t.result || '').toLocaleUpperCase('tr-TR').includes('DEĞİL') && !String(t.result || '').toLocaleUpperCase('tr-TR').includes('KISMEN')).length;
    const partialTests = yTests.filter((t) => String(t.result || '').toLocaleUpperCase('tr-TR').includes('KISMEN')).length;
    const ineffectiveTests = Math.max(0, yTests.length - effectiveTests - partialTests);
    const effectivenessPct = yTests.length > 0 ? ((effectiveTests / yTests.length) * 100).toFixed(1) : (selectedYear === 'Tümü' && stats.effectivenessRate ? Number(stats.effectivenessRate).toFixed(1) : '0.0');

    const severityCounts = { Kritik: 0, Yüksek: 0, Orta: 0, Düşük: 0 };
    yDefs.forEach((d) => {
        const lvl = normalizeRiskLevel(d.severity || d.risk || 'Orta');
        if (lvl && lvl in severityCounts) severityCounts[lvl as keyof typeof severityCounts]++;
    });

    // Birim bazlı kontrol etkinliği (gerçek test verisinden hesaplanır)
    const unitStatsMap = new Map<string, { total: number; effective: number }>();
    inventory.forEach((ctrl) => {
        const dept = ctrl.department || 'Genel';
        if (!unitStatsMap.has(dept)) unitStatsMap.set(dept, { total: 0, effective: 0 });
    });
    yTests.forEach((t) => {
        const dept = t.control?.department || 'Genel';
        const cur = unitStatsMap.get(dept) || { total: 0, effective: 0 };
        cur.total += 1;
        const r = String(t.result || '').toLocaleUpperCase('tr-TR');
        if (r === 'ETKİN' || r === 'ETKIN') cur.effective += 1;
        unitStatsMap.set(dept, cur);
    });
    const unitEffectiveness = Array.from(unitStatsMap.entries())
        .map(([label, v]) => ({
            label,
            score: v.total > 0 ? Math.round((v.effective / v.total) * 100) : 0,
            total: v.total,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6);

    const approvedAssessments = yAssessments.filter((a) => a.verificationResult === 'Onaylandı').length;
    const rcsaCompliancePct = yAssessments.length > 0 ? Math.round((approvedAssessments / yAssessments.length) * 100) : 0;

    const controlTeamRows = staff.map((u: any) => ({
        id: u.id,
        ad: u.displayName || u.name || u.username || '-',
        unvan: u.title || 'Uzman',
        birim: u.department || 'İç Kontrol ve Uyum Müdürlüğü',
        testSayisi: yTests.filter((t) => t.testerId === u.id || t.testerName === (u.displayName || u.name)).length,
        acikEksiklik: yDefs.filter((d) => (d.responsibleUnit || d.control?.department) === u.department && !['Kapalı', 'Kapatıldı'].includes(d.status || '')).length,
        egitimSaat: u.cpeHours || (Array.isArray(u.trainings) ? u.trainings.reduce((s: number, tr: any) => s + (Number(tr.hours) || 0), 0) : 0),
        durum: u.isActive === false ? 'PASİF' : 'AKTİF',
    }));

    const handleRefresh = async () => {
        await loadAll(true);
        showToast('Yönetici paneli verileri güncellendi.', 'success');
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Yönetici Paneli" subtitle="Üst yönetim özet göstergeleri, stratejik kontrol metrikleri ve Denetim Komitesi raporlama görünümü" />
            <PageToolbar
                noSearch={true}
                onRefresh={handleRefresh}
                leftActions={
                    <div className="flex items-center gap-4">
                        <SegmentedTabs
                            tabs={[
                                { id: 'overview', label: 'Genel Bakış', icon: Target },
                                { id: 'team', label: 'Kadro ve Kaynak', icon: Users },
                                { id: 'quality', label: 'Kalite Göstergeleri', icon: Shield }
                            ]}
                            activeTab={activeTab}
                            onChange={(id) => setActiveTab(id as any)}
                        />
                        {lastUpdate && <p className="text-sm text-gray-500 font-medium hidden md:block border-l pl-4 border-gray-200">Son güncelleme: {lastUpdate}</p>}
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

            {loading ? (
                <LoadingState message="İç kontrol yönetici metrikleri yükleniyor..." />
            ) : (
                <>
                    {/* ===== GENEL BAKIŞ SEKMESİ ===== */}
                    {activeTab === 'overview' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <StatCard title="Aktif Kontrol Noktası" value={totalControls} icon={Layers} color="blue" />
                                <StatCard title="Tamamlanan Test" value={totalTests} icon={ShieldCheck} color="emerald" />
                                <StatCard title="Açık Eksiklik" value={openDefs} icon={AlertOctagon} color="rose" />
                                <StatCard title="Kontrol Etkinlik Oranı" value={`%${effectivenessPct}`} icon={TrendingUp} color="purple" />
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <DashboardWidget title="Kontrol Test Etkinlik Dağılımı" icon={BarChart3}>
                                    <div className="space-y-3">
                                        {[
                                            { label: 'Etkin Test Sonuçları', count: effectiveTests, total: Math.max(yTests.length, 1), color: 'bg-emerald-500' },
                                            { label: 'Kısmen Etkin / Gelişime Açık', count: partialTests, total: Math.max(yTests.length, 1), color: 'bg-amber-500' },
                                            { label: 'Etkin Değil / Yetersiz', count: ineffectiveTests, total: Math.max(yTests.length, 1), color: 'bg-rose-500' },
                                        ].map((item) => (
                                            <div key={item.label} className="space-y-1">
                                                <div className="flex justify-between text-xs">
                                                    <span className="font-semibold text-slate-700">{item.label}</span>
                                                    <span className="font-bold text-slate-900 tabular-nums">{item.count} / {yTests.length}</span>
                                                </div>
                                                <div className="w-full bg-slate-100 rounded-full h-2">
                                                    <div className={`${item.color} h-2 rounded-full transition-all`} style={{ width: `${(item.count / item.total) * 100}%` }} />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </DashboardWidget>

                                <DashboardWidget title="Eksiklik Öncelik Dağılımı" icon={AlertTriangle}>
                                    <div className="space-y-3">
                                        {(['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const).map((label) => {
                                            const palette = RISK_PALETTE[label];
                                            return (
                                                <div key={label} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-2.5 h-2.5 rounded-full ${palette.dot}`} />
                                                        <span className="text-xs font-semibold text-slate-700">{label} Öncelik</span>
                                                    </div>
                                                    <span className={`text-sm font-bold ${palette.text} tabular-nums`}>{severityCounts[label]}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </DashboardWidget>
                            </div>

                            <DashboardWidget title="Son Kontrol Faaliyetleri" icon={Activity}>
                                <div className="space-y-2">
                                    {yTests.slice(0, 3).map((t) => (
                                        <DashboardListItem
                                            key={t.id}
                                            title={`${t.control?.code || 'KNT'} - ${t.control?.title || 'Kontrol Testi'}`}
                                            subtitle={`Dönem: ${t.period || '-'} • Yöntem: ${t.testMethod || 'Örneklem'}`}
                                            rightContent={<StatusBadge value={t.result || 'Etkin'} type="status" />}
                                        />
                                    ))}
                                    {yDefs.slice(0, 2).map((d) => (
                                        <DashboardListItem
                                            key={d.id}
                                            title={`${d.code || 'EKS'} - ${d.title || 'Kontrol Eksikliği'}`}
                                            subtitle={`Birim: ${d.responsibleUnit || d.control?.department || '-'} • Önem: ${d.severity || 'Orta'}`}
                                            rightContent={<StatusBadge value={d.status || 'Açık'} type="status" />}
                                        />
                                    ))}
                                    {yTests.length === 0 && yDefs.length === 0 && (
                                        <p className="text-xs text-slate-500 py-4 text-center">Henüz kayıtlı kontrol faaliyeti bulunmamaktadır.</p>
                                    )}
                                </div>
                            </DashboardWidget>
                        </div>
                    )}

                    {/* ===== KADRO & KAYNAK SEKMESİ ===== */}
                    {activeTab === 'team' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <StatCard title="Kayıtlı Personel" value={controlTeamRows.length} icon={Users} color="blue" />
                                <StatCard title="Aktif Kadro" value={controlTeamRows.filter((r) => r.durum === 'AKTİF').length} icon={Shield} color="purple" />
                                <StatCard title="Ortalama Test/Kişi" value={controlTeamRows.length > 0 ? (totalTests / controlTeamRows.length).toFixed(1) : '0.0'} icon={BarChart3} color="emerald" />
                                <StatCard title="Toplam Eğitim Saati" value={`${controlTeamRows.reduce((s, r) => s + r.egitimSaat, 0)}s`} icon={Award} color="amber" />
                            </div>

                            <DataTable
                                columns={[
                                    { key: 'ad', header: 'Personel', sortable: true, render: (item: any) => (
                                        <div>
                                            <div className="font-bold text-slate-900 text-xs">{item.ad}</div>
                                            <div className="text-[11px] text-slate-500">{item.unvan}</div>
                                        </div>
                                    ) },
                                    { key: 'birim', header: 'Birim', width: '220px', render: (item: any) => <UnitBadge name={item.birim}/> },
                                    { key: 'testSayisi', header: 'Test Sayısı', width: '120px', sortable: true, render: (item: any) => <span className="tabular-nums text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">{item.testSayisi}</span> },
                                    { key: 'acikEksiklik', header: 'Birim Açık Eksikliği', width: '150px', render: (item: any) => (
                                        <span className={`tabular-nums text-xs font-bold px-2 py-0.5 rounded ${item.acikEksiklik > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                            {item.acikEksiklik}
                                        </span>
                                    ) },
                                    { key: 'egitimSaat', header: 'Eğitim (Saat)', width: '130px', render: (item: any) => <span className="tabular-nums text-xs font-semibold text-slate-700">{item.egitimSaat} Saat</span> },
                                    { key: 'durum', header: 'Durum', width: '120px', render: (item: any) => <StatusBadge value={item.durum} type="status" /> }
                                ]}
                                data={controlTeamRows}
                                rowKey="id"
                                paginated
                                itemsPerPage={10}
                            />
                        </div>
                    )}

                    {/* ===== KALİTE METRİKLERİ SEKMESİ ===== */}
                    {activeTab === 'quality' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <StatCard title="Genel Kontrol Etkinliği" value={`%${effectivenessPct}`} icon={TrendingUp} color="emerald" />
                                <StatCard title="Açık / Toplam Eksiklik" value={`${openDefs} / ${yDefs.length}`} icon={Clock} color="blue" />
                                <StatCard title="RCSA Doğrulama Uyumu" value={`%${rcsaCompliancePct}`} icon={CheckCircle2} color="purple" />
                                <StatCard title="Kayıtlı Test Sayısı" value={totalTests} icon={ShieldCheck} color="amber" />
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <DashboardWidget title="Birim Bazlı Kontrol Etkinliği" icon={BarChart3}>
                                    <div className="space-y-3">
                                        {unitEffectiveness.length === 0 ? (
                                            <p className="text-xs text-slate-500 py-4 text-center">Birim bazlı test verisi henüz oluşmamıştır.</p>
                                        ) : unitEffectiveness.map((item) => (
                                            <div key={item.label} className="space-y-1">
                                                <div className="flex justify-between text-xs">
                                                    <span className="font-semibold text-slate-700">{item.label}</span>
                                                    <span className="font-bold text-slate-900 tabular-nums">%{item.score} ({item.total} test)</span>
                                                </div>
                                                <div className="w-full bg-slate-100 rounded-full h-2">
                                                    <div className={`${item.score >= 85 ? 'bg-emerald-500' : item.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'} h-2 rounded-full transition-all`} style={{ width: `${item.score}%` }} />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </DashboardWidget>

                                <DashboardWidget title="RCSA Gönderim ve Doğrulama Durumu" icon={FileBarChart}>
                                    <DataTable
                                        columns={[
                                            { key: 'department', header: 'Birim', render: (item: any) => <UnitBadge name={item.department}/> },
                                            { key: 'period', header: 'Dönem', width: '110px' },
                                            { key: 'status', header: 'Durum', width: '150px', render: (item: any) => <StatusBadge value={item.verificationResult === 'BEKLEMEDE' || !item.verificationResult ? 'Doğrulama Bekliyor' : item.verificationResult} type="status" /> },
                                        ]}
                                        data={yAssessments.slice(0, 10)}
                                        rowKey="id"
                                        paginated
                                        itemsPerPage={10}
                                    />
                                </DashboardWidget>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export default function ControlExecutiveDashboard() {
    return (
        <RequireRole allowedRoles={['CONTROL_ADMIN', 'CONTROL_MANAGER', 'KONTROL_YONETICISI', 'COMPLIANCE_ADMIN', 'ADMIN', 'SUPER_ADMIN']}>
            <ControlExecutiveDashboardContent />
        </RequireRole>
    );
}
