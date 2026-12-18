'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { TrendingUp } from 'lucide-react';
import SectionCard from '@/components/ui/SectionCard';
import { useTheme } from '@/context/ThemeContext';

interface ProjectionChartProps {
    data: Array<{ ay: string; deger: number }>;
    title: string;
    yAxisLabel?: string;
}

export default function ProjectionChart({ data, title, yAxisLabel = 'Değer' }: ProjectionChartProps) {
    const { isDark } = useTheme();
    const axisStroke = isDark ? '#94a3b8' : '#6b7280';
    const gridStroke = isDark ? '#1e293b' : '#e5e7eb';

    return (
        <SectionCard title={title} icon={<TrendingUp size={16} />} compact>

            <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis
                        dataKey="ay"
                        stroke={axisStroke}
                        style={{ fontSize: '12px' }}
                    />
                    <YAxis
                        stroke={axisStroke}
                        style={{ fontSize: '12px' }}
                        label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fill: axisStroke }}
                    />
                    <Tooltip
                        contentStyle={{
                            backgroundColor: isDark ? '#1e293b' : '#fff',
                            border: `1px solid ${isDark ? '#334155' : '#e5e7eb'}`,
                            color: isDark ? '#f1f5f9' : '#111827',
                            borderRadius: '8px',
                            padding: '8px',
                        }}
                        formatter={(value: any) => `%${(value * 100).toFixed(2)}`}
                    />
                    <Legend />
                    <Line
                        type="monotone"
                        dataKey="deger"
                        stroke="#009c45"
                        strokeWidth={2}
                        dot={{ fill: '#009c45', r: 4 }}
                        activeDot={{ r: 6 }}
                        name="Değer"
                    />
                </LineChart>
            </ResponsiveContainer>
        </SectionCard>
    );
}
