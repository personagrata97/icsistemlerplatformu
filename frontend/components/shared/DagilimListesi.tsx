import React from 'react';
import ProgressBar from '@/components/ui/ProgressBar';
import EmptyState from '@/components/ui/EmptyState';

/** Adetlerin büyükten küçüğe dağılımı; çubuk uzunluğu en büyük adede göredir */
export default function DagilimListesi({ satirlar, bos }: { satirlar: { ad: string; adet: number }[]; bos: string }) {
    if (!satirlar.length) return <EmptyState variant="minimal" title={bos} />;
    const enCok = Math.max(...satirlar.map(s => s.adet), 1);
    return (
        <ul className="space-y-3">
            {[...satirlar].sort((a, b) => b.adet - a.adet || a.ad.localeCompare(b.ad, 'tr')).map(s => (
                <li key={s.ad}>
                    <div className="mb-1 flex justify-between gap-3 text-sm">
                        <span className="text-slate-700">{s.ad}</span>
                        <span className="font-semibold tabular-nums text-slate-900">{s.adet.toLocaleString('tr-TR')}</span>
                    </div>
                    <ProgressBar value={(s.adet / enCok) * 100} anlam="info" showLabel={false} />
                </li>
            ))}
        </ul>
    );
}
