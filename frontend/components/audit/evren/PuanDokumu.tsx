import { UserCheck } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import type { RiskPuani, Seviye } from '@/lib/evren';

const isaretli = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** Risk puanı ve puanın hangi bilgiden kaç geldiği. Satırların toplamı puandır. */
export default function PuanDokumu({ hesap, elleSeviye }: { hesap: RiskPuani; elleSeviye?: Seviye | null }) {
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-3xl font-bold tabular-nums text-slate-900">{hesap.puan}<span className="ml-1 text-sm font-medium text-slate-500">/ 100</span></p>
                <StatusBadge type="risk" value={elleSeviye ?? hesap.seviye} />
            </div>
            {elleSeviye && elleSeviye !== hesap.seviye && (
                <p className="flex items-center gap-1.5 text-xs text-slate-600"><UserCheck size={14} className="shrink-0" />Seviye elle seçildi; puana göre {hesap.seviye}.</p>
            )}
            <dl className="divide-y divide-slate-100 text-sm">
                {hesap.dokum.map(s => (
                    <div key={s.ad} className="flex items-baseline justify-between gap-4 py-2">
                        <dt className="min-w-0 text-slate-700">{s.ad}<span className="ml-2 text-xs text-slate-500">{s.deger}</span></dt>
                        <dd className={`shrink-0 font-semibold tabular-nums ${s.puan < 0 ? 'text-emerald-700' : 'text-slate-900'}`}>{isaretli(s.puan)}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
