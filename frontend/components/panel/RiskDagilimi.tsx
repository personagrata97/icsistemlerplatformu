import Link from 'next/link';
import DashboardWidget from '@/components/ui/DashboardWidget';
import ProgressBar from '@/components/ui/ProgressBar';
import type { RiskSayilari } from '@/lib/panel';
import type { RiskLevel } from '@/lib/risk-colors';

const RISKLER: RiskLevel[] = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];

/** Kayıtların risk seviyesine göre sayısı ve payı; satır, o seviyedeki kayıtların listesini açar. */
export default function RiskDagilimi({ baslik, sayilar, toplamAdi, yol }: { baslik: string; sayilar: RiskSayilari; toplamAdi: string; yol: (risk: RiskLevel) => string }) {
    const toplam = RISKLER.reduce((t, r) => t + sayilar[r], 0);
    return (
        <DashboardWidget widgetType="risk" title={baslik}>
            <div className="flex flex-1 flex-col justify-between gap-1">
                {RISKLER.map(r => (
                    <Link key={r} href={yol(r)} className="-mx-2 block rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
                        <div className="mb-1.5 flex justify-between text-sm"><span className="text-slate-600">{r}</span><span className="font-semibold tabular-nums text-slate-900">{sayilar[r]}</span></div>
                        <ProgressBar value={toplam ? (sayilar[r] / toplam) * 100 : 0} risk={r} showLabel={false} />
                    </Link>
                ))}
                <div className="mt-2 flex justify-between border-t border-slate-100 pt-3 text-sm"><span className="text-slate-500">{toplamAdi}</span><span className="text-lg font-bold tabular-nums text-slate-900">{toplam}</span></div>
            </div>
        </DashboardWidget>
    );
}
