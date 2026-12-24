import React from 'react';
import { clsx } from 'clsx';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import Tooltip from '@/components/ui/Tooltip';
import { formatDate } from '@/lib/format-utils';

export type CizelgeTonu = 'plan' | 'suruyor' | 'tamam' | 'gecikme' | 'pasif';
export interface CizelgeSatiri {
    id: string;
    ad: string;
    alt?: string;
    /** Tarihi yoksa satırda çubuk yerine bu metin görünür */
    bos?: string;
    ilk?: string | Date | null;
    son?: string | Date | null;
    ton?: CizelgeTonu;
    onClick?: () => void;
}
interface ZamanCizelgesiProps {
    satirlar: CizelgeSatiri[];
    /** Verilmezse satırların kapsadığı aylar gösterilir */
    ilkAy?: Date;
    sonAy?: Date;
}

const TON: Record<CizelgeTonu, [renk: string, ad: string]> = {
    plan: ['bg-purple-400', 'Planlanan'], suruyor: ['bg-amber-500', 'Sürüyor'], tamam: ['bg-emerald-500', 'Tamamlandı'], gecikme: ['bg-orange-500', 'Gecikti'], pasif: ['bg-slate-300', 'İptal'],
};
const GUN = 86400000;
const gun = (t: string | Date) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const ayBasi = (t: number, kay = 0) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + kay, 1); };

/** Tarih aralıklarını ay sütunları üzerinde gösterir; denetim takvimi ve plan takvimi aynı bileşeni kullanır. */
export default function ZamanCizelgesi({ satirlar, ilkAy, sonAy }: ZamanCizelgesiProps) {
    const tarihler = satirlar.flatMap(s => [s.ilk, s.son]).filter((t): t is string | Date => !!t).map(gun);
    if (!tarihler.length && !(ilkAy && sonAy)) return null;
    const bas = ayBasi(Math.min(...tarihler, ...(ilkAy ? [gun(ilkAy)] : [])));
    const son = ayBasi(Math.max(...tarihler, ...(sonAy ? [gun(sonAy)] : [])), 1);
    const aylar: number[] = [];
    for (let t = bas; t < son; t = ayBasi(t, 1)) aylar.push(t);
    const yer = (t: number) => ((t - bas) / (son - bas)) * 100;
    const birdenCokYil = new Date(bas).getUTCFullYear() !== new Date(son - GUN).getUTCFullYear();
    const bugun = gun(new Date());

    const tonlar = [...new Set(satirlar.filter(s => s.ilk && s.son).map(s => s.ton ?? 'plan'))];

    return (
        <>
        <div className="overflow-x-auto">
            <div className="min-w-[760px]">
                <div className="flex border-b border-slate-200">
                    <div className="w-56 shrink-0" />
                    <div className="relative flex-1 h-8">
                        {aylar.map(a => (
                            <span key={a} className="absolute top-2 text-[11px] font-semibold text-slate-500 text-center truncate" style={{ left: `${yer(a)}%`, width: `${yer(ayBasi(a, 1)) - yer(a)}%` }}>
                                {new Date(a).toLocaleDateString('tr-TR', { month: 'short', timeZone: 'UTC', ...(birdenCokYil ? { year: '2-digit' } : {}) })}
                            </span>
                        ))}
                    </div>
                </div>
                {satirlar.map(s => {
                    const [ilk, bitis] = [s.ilk ? gun(s.ilk) : null, s.son ? gun(s.son) : null];
                    return (
                        <div key={s.id} className={clsx('flex items-center border-b border-slate-100 last:border-0', s.onClick && 'cursor-pointer hover:bg-slate-50')} onClick={s.onClick}>
                            <div className="w-56 shrink-0 pr-4 py-2 min-w-0">
                                <OverflowTooltip content={s.ad} className="text-xs font-semibold text-slate-800 block truncate">{s.ad}</OverflowTooltip>
                                {s.alt && <span className="text-[11px] text-slate-500 block truncate">{s.alt}</span>}
                            </div>
                            <div className="relative flex-1 self-stretch min-h-[44px]">
                                {aylar.slice(1).map(a => <span key={a} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: `${yer(a)}%` }} />)}
                                {bugun >= bas && bugun < son && <span className="absolute inset-y-0 w-px bg-rose-400" style={{ left: `${yer(bugun)}%` }} />}
                                {ilk !== null && bitis !== null ? (
                                    <div className="absolute inset-y-0 flex items-center" style={{ left: `${yer(ilk)}%`, width: `max(8px, ${yer(bitis + GUN) - yer(ilk)}%)` }}>
                                        <Tooltip content={`${formatDate(s.ilk)} - ${formatDate(s.son)}`}>
                                            <span className={clsx('block h-4 w-full rounded', TON[s.ton ?? 'plan'][0])} />
                                        </Tooltip>
                                    </div>
                                ) : <span className="absolute inset-y-0 left-3 flex items-center text-xs text-slate-400">{s.bos ?? 'Tarih girilmedi'}</span>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
        <div className="flex flex-wrap gap-4 mt-4 text-xs text-slate-600">
            {tonlar.map(t => <span key={t} className="inline-flex items-center gap-1.5"><span className={clsx('w-3 h-3 rounded', TON[t][0])} />{TON[t][1]}</span>)}
            {bugun >= bas && bugun < son && <span className="inline-flex items-center gap-1.5"><span className="w-px h-3 bg-rose-400" />Bugün</span>}
        </div>
        </>
    );
}
