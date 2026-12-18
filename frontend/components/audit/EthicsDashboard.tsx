import React from 'react';
import StatCard from '@/components/ui/StatCard';
import SectionCard from '@/components/ui/SectionCard';
import { useTheme } from '@/context/ThemeContext';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import { Gavel, FileText, Users, AlertCircle, TrendingUp, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface EthicsStats {
    totalReports: number;
    openReports: number;
    investigating: number;
    closedReports: number;
    overdueReports: number;
    disciplinaryCount?: number;
    convertedToReport?: number;
    referrals?: number;
    categoryBreakdown: { category: string; count: number }[];
    outcomeBreakdown?: { outcome: string; count: number }[];
}

interface EthicsDashboardProps {
    stats: EthicsStats;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];
const OUTCOME_COLORS = {
    'Disiplin İşlemi Uygulandı': '#DC2626', // Red
    'Soruşturma Raporu Yazıldı': '#F59E0B', // Amber
    'Asılsız Bulundu': '#10B981', // Green
    'İK\'ya Devredildi': '#3B82F6', // Blue
    'İlgili Birime Aktarıldı': '#3B82F6', // Blue
    'Diğer': '#9CA3AF' // Gray
};

export default function EthicsDashboard({ stats }: EthicsDashboardProps) {
    const { isDark } = useTheme();
    const gridStroke = isDark ? '#1e293b' : '#e5e7eb';
    const axisTickColor = isDark ? '#cbd5e1' : '#374151';
    const tooltipStyle = isDark
        ? { backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f1f5f9', borderRadius: '8px' }
        : { borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' };

    // Prepare chart data
    const categoryData = stats.categoryBreakdown || [];
    const outcomeData = stats.outcomeBreakdown || [];

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">

            {/* 1. KPI Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Disiplin İşlemi"
                    value={stats.disciplinaryCount || 0}
                    icon={<Gavel size={20} />}
                    color="red"
                    subtext="Sonuçlanan dosyalardan"
                    badgeText={`%${stats.closedReports > 0 ? Math.round(((stats.disciplinaryCount || 0) / stats.closedReports) * 100) : 0} Başarı`}
                    badgeColor="text-red-600 bg-red-50"
                    infoTooltip="İncelenen ve ihlali doğrulanarak Disiplin Komitesi kararı/aksiyonu ile sonuçlanan bildirimlerin sayısı."
                />

                <StatCard
                    title="Rapora Dönüşen"
                    value={stats.convertedToReport || 0}
                    icon={<FileText size={20} />}
                    color="amber"
                    subtext="Resmi rapora bağlanan"
                    badgeText="Denetim"
                    badgeColor="text-amber-600 bg-amber-50"
                    infoTooltip="Yapılan inceleme neticesinde resmi denetim/soruşturma raporuna dönüştürülen etik ihbar sayısı."
                />

                <StatCard
                    title="Birim Devri (İK vb.)"
                    value={stats.referrals || 0}
                    icon={<Users size={20} />}
                    color="blue"
                    subtext="İlgili birimlere iletilen"
                    infoTooltip="Denetim komitesi dışında, aksiyon için yetkili departmanlara (İnsan Kaynakları vb.) yönlendirilen bildirimler."
                />

                <StatCard
                    title="SLA Aşımı"
                    value={stats.overdueReports || 0}
                    icon={<AlertCircle size={20} />}
                    color="purple"
                    subtext="Süresi geçen dosyalar"
                    badgeText={stats.overdueReports > 0 ? "Aksiyon Al" : undefined}
                    badgeColor="text-white bg-red-500 animate-pulse"
                    infoTooltip="Yönetmelikte belirlenen maksimum inceleme/sonuçlandırma süresini (SLA) aşmış olan bildirimlerin sayısı."
                />
            </div>

            {/* 2. Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Outcome Analysis */}
                <SectionCard
                    title="Kapanış ve Sonuç Analizi"
                    icon={<CheckCircle2 size={16} />}
                    className="lg:col-span-2"
                    actions={
                        <span className="px-2.5 py-1 bg-green-50 text-green-700 rounded-md border border-green-100 text-xs font-semibold">
                            Kapatılan: {stats.closedReports}
                        </span>
                    }
                >
                    <div className="h-64 w-full">
                        {outcomeData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={outcomeData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke={gridStroke} />
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="outcome" type="category" width={150} tick={{ fontSize: 11, fill: axisTickColor }} />
                                    <Tooltip
                                        cursor={{ fill: isDark ? 'rgba(148,163,184,0.12)' : '#f4f4f5' }}
                                        contentStyle={tooltipStyle}
                                        itemStyle={{ color: isDark ? '#e2e8f0' : '#111827' }}
                                        formatter={(value, name) => [value, name === 'count' ? 'Sayı' : name]}
                                    />
                                    <Bar dataKey="count" name="Sayı" fill="#4F46E5" radius={[0, 4, 4, 0]} barSize={20}>
                                        {
                                            outcomeData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={OUTCOME_COLORS[entry.outcome as keyof typeof OUTCOME_COLORS] || '#6366F1'} />
                                            ))
                                        }
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400">
                                <TrendingUp size={32} className="mb-2 opacity-50" />
                                <p className="text-sm">Henüz kapanmış dosya verisi yok.</p>
                            </div>
                        )}
                    </div>
                </SectionCard>

                {/* Category Breakdown */}
                <SectionCard
                    title="Kategori Dağılımı"
                    icon={<ShieldAlert size={16} />}
                >
                    <div className="h-64 w-full">
                        {categoryData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={categoryData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                        dataKey="count"
                                    >
                                        {categoryData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={tooltipStyle}
                                        itemStyle={{ color: isDark ? '#e2e8f0' : '#111827' }}
                                        formatter={(value, name) => [value, name === 'count' ? 'Sayı' : name]}
                                    />
                                    <Legend iconSize={8} wrapperStyle={{ fontSize: '11px', color: axisTickColor }} />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400">
                                <p className="text-sm">Veri yok.</p>
                            </div>
                        )}
                    </div>
                </SectionCard>

            </div>
        </div>
    );
}
