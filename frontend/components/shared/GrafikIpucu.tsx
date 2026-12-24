import React from 'react';

/** Grafiklerin ortak ipucu kutusu: üstte dönem, altında değerler */
export default function GrafikIpucu({ baslik, satirlar }: { baslik: React.ReactNode; satirlar: { ad?: string; deger: React.ReactNode }[] }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
            <div className="text-slate-500">{baslik}</div>
            {satirlar.map((s, i) => (
                <div key={s.ad ?? i} className="flex justify-between gap-4 font-semibold tabular-nums text-slate-900">
                    {s.ad && <span className="font-normal text-slate-600">{s.ad}</span>}
                    {s.deger}
                </div>
            ))}
        </div>
    );
}
