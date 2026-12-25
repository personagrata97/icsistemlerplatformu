import React from 'react';
import { Minus, Plus } from 'lucide-react';
import Alert from '@/components/ui/Alert';
import type { YetkiEtkisi, YetkiSatiri } from '@/lib/erisim-api';

/** Yetkiler modüllerine göre gruplanır */
export function YetkiGruplari({ yetkiler, simge }: { yetkiler: YetkiSatiri[]; simge?: React.ReactNode }) {
    const moduller = [...new Set(yetkiler.map(y => y.modulAdi))];
    return (
        <div className="space-y-4">
            {moduller.map(m => (
                <div key={m}>
                    <p className="mb-1.5 text-xs font-semibold text-slate-500">{m}</p>
                    <ul className="grid gap-x-6 gap-y-1.5 text-sm text-slate-700 sm:grid-cols-2">
                        {yetkiler.filter(y => y.modulAdi === m).map(y => <li key={y.ad} className="flex items-start gap-2">{simge}<span className="min-w-0">{y.ad}</span></li>)}
                    </ul>
                </div>
            ))}
        </div>
    );
}

export function CakismaUyarisi({ cakisma }: { cakisma: string[] }) {
    if (!cakisma.length) return null;
    return <Alert size="sm" variant="warning" title="Görev ayrılığı" description={cakisma.map(c => <p key={c}>{c}</p>)} />;
}

/** Bir değişiklikle verilen ve kaldırılan yetkiler */
export default function YetkiFarki({ fark }: { fark: Pick<YetkiEtkisi, 'verilen' | 'kaldirilan'> }) {
    const bolumler = [
        { ad: 'Eklenen Yetkiler', satirlar: fark.verilen, simge: <Plus size={14} className="mt-1 shrink-0 text-emerald-600" /> },
        { ad: 'Kaldırılan Yetkiler', satirlar: fark.kaldirilan, simge: <Minus size={14} className="mt-1 shrink-0 text-red-600" /> },
    ].filter(b => b.satirlar.length);
    if (!bolumler.length) return <p className="text-sm text-slate-500">Kişinin yetkileri değişmiyor.</p>;
    return (
        <div className="space-y-5">
            {bolumler.map(b => (
                <section key={b.ad} className="space-y-3">
                    <p className="text-sm font-bold text-slate-800">{b.ad} <span className="font-medium text-slate-500">({b.satirlar.length})</span></p>
                    <YetkiGruplari yetkiler={b.satirlar} simge={b.simge} />
                </section>
            ))}
        </div>
    );
}
