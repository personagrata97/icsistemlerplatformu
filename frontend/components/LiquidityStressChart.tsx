'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { BarChart3 } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import { useTheme } from '@/context/ThemeContext';

interface LiquidityStressChartProps {
    data: Array<{
        senaryo_ad: string;
        lcr_deger: number;
        risk_seviyesi: string;
    }>;
}

export default function LiquidityStressChart({ data }: LiquidityStressChartProps) {
    const { isDark } = useTheme();
    const axisTickColor = isDark ? '#94a3b8' : '#4b5563';
    const gridStroke = isDark ? '#1e293b' : '#e5e7eb';

    // Senaryo adlarını daha okunaklı hale getir
    const formattedData = data.map(item => {
        let name = item.senaryo_ad;
        if (name === 'TESLIMAT_ARTIS_25') name = 'Teslimat (+%25)';
        if (name === 'IPTAL_ARTIS_20') name = 'İptal (+%20)';
        if (name === 'TAHSILAT_DUSUS_15') name = 'Tahsilat (-%15)';
        return { ...item, name };
    });

    const getBarColor = (riskLevel: string) => {
        switch (riskLevel) {
            case 'RED': return '#ef4444';
            case 'YELLOW': return '#facc15';
            case 'GREEN': return '#10b981';
            default: return '#3b82f6';
        }
    };

    return (
        <SectionCard
            title="Likidite Stres Testi (LCR)"
            icon={<BarChart3 size={16} />}
            compact
        >
            <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={formattedData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                        <XAxis dataKey="name" fontSize={12} tick={{ fill: axisTickColor }} stroke={gridStroke} />
                        <YAxis domain={[0, 'auto']} tick={{ fill: axisTickColor }} stroke={gridStroke} />
                        <Tooltip
                            cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'transparent' }}
                            contentStyle={
                                isDark
                                    ? { backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f1f5f9', borderRadius: '8px' }
                                    : { borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }
                            }
                        />
                        <Legend wrapperStyle={{ color: isDark ? '#cbd5e1' : '#374151' }} />
                        <Bar dataKey="lcr_deger" name="LCR Değeri" radius={[4, 4, 0, 0]}>
                            {formattedData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={getBarColor(entry.risk_seviyesi)} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <div className="mt-4 text-sm text-gray-500">
                <p>* LCR {'>'} 1.0 olması beklenir (Yeşil bölge).</p>
            </div>
        </SectionCard>
    );
}
