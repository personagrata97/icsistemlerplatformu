import { AlertCircle, ListChecks, Target } from 'lucide-react';
import AuditGanttChart from '@/components/audit/AuditGanttChart';
import MetinBolumu from '@/components/ui/MetinBolumu';
import SectionCard from '@/components/ui/SectionCard';
import type { Finding } from '@/lib/audit-api';
import { BULGU, SONUCLANMIS, TAKIPTEKI } from '@/lib/finding-status';
import { RISK_PALETTE } from '@/lib/risk-colors';

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const;
const DURUMLAR = [
    { ad: 'Hazırlanan', renk: 'bg-slate-50 border-slate-200', yazi: 'text-slate-700' },
    { ad: 'Birimde', renk: 'bg-amber-50 border-amber-100', yazi: 'text-amber-700' },
    { ad: 'Takip Edilen', renk: 'bg-blue-50 border-blue-100', yazi: 'text-blue-700' },
    { ad: 'Sonuçlanan', renk: 'bg-emerald-50 border-emerald-100', yazi: 'text-emerald-700' },
] as const;

/** Her bulgu tek bir gruba girer, grupların toplamı bulgu sayısını verir. */
const grubu = (b: Finding): typeof DURUMLAR[number]['ad'] => {
    if (SONUCLANMIS.includes(b.status)) return 'Sonuçlanan';
    if (TAKIPTEKI.includes(b.status)) return 'Takip Edilen';
    return b.notificationDate || b.status === BULGU.TEBLIG_EDILDI || b.status === BULGU.BIRIM_YANITLADI ? 'Birimde' : 'Hazırlanan';
};
const Sayi = ({ ad, sayi, renk, yazi }: { ad: string; sayi: number; renk: string; yazi: string }) => (
    <div className={`rounded-lg border p-3 text-center ${renk} ${yazi}`}>
        <p className="text-xl font-bold tabular-nums">{sayi}</p>
        <p className="mt-0.5 text-xs font-medium">{ad}</p>
    </div>
);

/** Denetimin amacı ve kapsamı, bulguların dağılımı ve takvimi. `kapali`: ekipte olmayana ya da beyan vermeyene kapsam açılmaz. */
export default function AuditOverviewTab({ denetim, bulgular, kapali }: { denetim: any; bulgular: Finding[]; kapali: boolean }) {
    return (
        <div className="space-y-6">
            {!kapali && (
                <SectionCard title="Amaç ve Kapsam" icon={<Target />}>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                        {([['Amaç', denetim.objective], ['Kapsam', denetim.scope], ['Yöntem', denetim.methodology], ['Ölçütler', denetim.criteria]] as const)
                            .map(([baslik, metin]) => <MetinBolumu key={baslik} baslik={baslik}>{metin || 'Girilmedi'}</MetinBolumu>)}
                    </div>
                </SectionCard>
            )}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <SectionCard title="Bulguların Risk Dağılımı" icon={<AlertCircle />}>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {RISKLER.map(r => <Sayi key={r} ad={r} sayi={bulgular.filter(b => b.riskLevel === r).length} renk={RISK_PALETTE[r].cardLight} yazi={RISK_PALETTE[r].text} />)}
                    </div>
                </SectionCard>
                <SectionCard title="Bulguların Durumu" icon={<ListChecks />}>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {DURUMLAR.map(d => <Sayi key={d.ad} {...d} sayi={bulgular.filter(b => grubu(b) === d.ad).length} />)}
                    </div>
                </SectionCard>
            </div>
            <AuditGanttChart auditData={denetim} />
        </div>
    );
}
