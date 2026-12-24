import React, { useMemo } from 'react';
import { AuditableUnit } from '@/lib/audit-api';
import { Activity, Info } from 'lucide-react';
import DashboardWidget from '@/components/ui/DashboardWidget';
import { RISK_PALETTE, type RiskLevel } from '@/lib/risk-colors';

interface RiskHeatmapProps {
    units: AuditableUnit[];
    onCellClick?: (inherentRisk: string, controlEffectiveness: string) => void;
}

/** Hücrenin rengi ve adı aynı tablodan gelir. */
const HUCRE_SEVIYESI: Record<string, Record<string, RiskLevel>> = {
    'Yüksek': { 'Zayıf': 'Kritik', 'Orta': 'Yüksek', 'Güçlü': 'Orta' },
    'Orta': { 'Zayıf': 'Yüksek', 'Orta': 'Orta', 'Güçlü': 'Düşük' },
    'Düşük': { 'Zayıf': 'Orta', 'Orta': 'Düşük', 'Güçlü': 'Düşük' },
};

export default function RiskHeatmap({ units, onCellClick }: RiskHeatmapProps) {
    // 3x3 Matrix Data Calculation
    const matrix = useMemo(() => {
        const data: Record<string, Record<string, number>> = {
            'Yüksek': { 'Zayıf': 0, 'Orta': 0, 'Güçlü': 0 },
            'Orta': { 'Zayıf': 0, 'Orta': 0, 'Güçlü': 0 },
            'Düşük': { 'Zayıf': 0, 'Orta': 0, 'Güçlü': 0 }
        };

        units.forEach(unit => {
            const inherent = (unit.inherentRisk || 'Orta') as string;
            const control = (unit.controlEffectiveness || 'Orta') as string;

            if (data[inherent] && data[inherent][control] !== undefined) {
                data[inherent][control]++;
            }
        });

        return data;
    }, [units]);

    return (
        <DashboardWidget 
            widgetType="heatmap" 
            title="Risk Isı Haritası"
            infoTooltip="Sistemdeki denetim birimlerinin Doğal Risk ve Kontrol Etkinliği eksenlerinde nerede konumlandığını gösteren 3x3 risk matrisidir."
        >
            <div className="flex flex-col items-center">
                {/* Y-Axis Label */}
                <div className="flex w-full">
                    <div className="w-8 flex items-center justify-center -rotate-90 font-bold text-slate-500 text-xs tracking-wider whitespace-nowrap h-[300px]">
                        DOĞAL RİSK
                    </div>

                    <div className="flex-1">
                        <div className="grid grid-cols-3 gap-2 mb-2">
                            {/* Izgara satırları */}
                            {['Yüksek', 'Orta', 'Düşük'].map((inherent) => (
                                <React.Fragment key={inherent}>
                                    {['Zayıf', 'Orta', 'Güçlü'].map((control) => (
                                        <div
                                            key={`${inherent}-${control}`}
                                            className={`
                                                h-24 rounded-lg flex flex-col items-center justify-center cursor-pointer
                                                transition-all hover:scale-[1.02] hover:shadow-md
                                                ${RISK_PALETTE[HUCRE_SEVIYESI[inherent][control]].solidBadge}
                                            `}
                                            onClick={() => onCellClick && onCellClick(inherent, control)}
                                        >
                                            <span className="text-2xl font-bold">{matrix[inherent] && matrix[inherent][control]}</span>
                                            <span className="text-xs font-semibold mt-1">
                                                {HUCRE_SEVIYESI[inherent][control]}
                                            </span>
                                        </div>
                                    ))}
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                </div>

                {/* X-Axis Label */}
                <div className="w-full pl-8">
                    <div className="grid grid-cols-3 text-center text-xs font-bold text-slate-500 mb-1">
                        <div>Zayıf</div>
                        <div>Orta</div>
                        <div>Güçlü</div>
                    </div>
                    <div className="text-center text-xs font-bold text-slate-500 tracking-wider">
                        KONTROL ETKİNLİĞİ
                    </div>
                </div>

                <div className="mt-6 flex items-start gap-2 text-xs text-slate-500 bg-slate-50 p-3 rounded-lg w-full">
                    <Info size={16} className="text-primary shrink-0 mt-0.5" />
                    <p>
                        Bu matris, denetim evrenindeki birimlerin <strong>Doğal Risk</strong> ve <strong>Kontrol Etkinliği</strong> seviyelerine göre dağılımını gösterir.
                        Kırmızı alanlar (sol üst) en yüksek riskli ve öncelikli denetlenmesi gereken alanları temsil eder.
                    </p>
                </div>
            </div>
        </DashboardWidget>
    );
}
