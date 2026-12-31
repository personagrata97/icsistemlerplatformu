import React from 'react';
import { clsx } from 'clsx';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import Tooltip from '@/components/ui/Tooltip';
import { formatDate } from '@/lib/format-utils';

export type CizelgeTonu = 'plan' | 'suruyor' | 'tamam' | 'gecikme' | 'pasif' | 'gorev' | 'izin' | 'egitim';
export interface CizelgeParcasi { ad: string; ilk: string | Date; son: string | Date; ton: CizelgeTonu }
export interface CizelgeSatiri {
    id: string;
    ad: string;
    alt?: string;
    /** Tarihi yoksa satırda çubuk yerine bu metin görünür */
    bos?: string;
    ilk?: string | Date | null;
    son?: string | Date | null;
    ton?: CizelgeTonu;
    /** Satırda birden çok aralık varsa; çakışanlar alt alta çizilir */
    parcalar?: CizelgeParcasi[];
    onClick?: () => void;
}
interface ZamanCizelgesiProps {
    satirlar: CizelgeSatiri[];
    /** Verilmezse satırların kapsadığı aylar gösterilir */
    ilkAy?: Date;
    sonAy?: Date;
}

const TON: Record<CizelgeTonu, [renk: string, ad: string]> = {
    plan: ['bg-blue-300', 'Planlanan'], suruyor: ['bg-blue-600', 'Sürüyor'], tamam: ['bg-emerald-500', 'Tamamlandı'], gecikme: ['bg-red-500', 'Gecikti'], pasif: ['bg-slate-300', 'İptal Edildi'],
    gorev: ['bg-blue-500', 'Görev'], izin: ['bg-amber-400', 'İzin'], egitim: ['bg-emerald-500', 'Eğitim'],
};
const GUN = 86400000;
const gun = (t: string | Date) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const ayBasi = (t: number, kay = 0) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + kay, 1); };

/** Çakışan aralıkları ayrı sıralara dağıtır */
function siralar(parcalar: CizelgeParcasi[]): CizelgeParcasi[][] {
    const sonuc: CizelgeParcasi[][] = [];
    for (const p of [...parcalar].sort((a, b) => gun(a.ilk) - gun(b.ilk))) {
        const sira = sonuc.find(s => gun(s[s.length - 1].son) < gun(p.ilk));
        if (sira) sira.push(p); else sonuc.push([p]);
    }
    return sonuc;
}

/** Tarih aralıklarını ay sütunları üzerinde gösterir; denetim takvimi ve plan takvimi aynı bileşeni kullanır. */
export default function ZamanCizelgesi({ satirlar, ilkAy, sonAy }: ZamanCizelgesiProps) {
    const tarihler = satirlar.flatMap(s => [s.ilk, s.son, ...(s.parcalar ?? []).flatMap(p => [p.ilk, p.son])]).filter((t): t is string | Date => !!t).map(gun);
    if (!tarihler.length && !(ilkAy && sonAy)) return null;
    const sabit = satirlar.some(s => s.parcalar) && ilkAy && sonAy;
    const bas = ayBasi(sabit ? gun(ilkAy) : Math.min(...tarihler, ...(ilkAy ? [gun(ilkAy)] : [])));
    const son = ayBasi(sabit ? gun(sonAy) : Math.max(...tarihler, ...(sonAy ? [gun(sonAy)] : [])), 1);
    const aylar: number[] = [];
    for (let t = bas; t < son; t = ayBasi(t, 1)) aylar.push(t);
    const yer = (t: number) => ((t - bas) / (son - bas)) * 100;
    const birdenCokYil = new Date(bas).getUTCFullYear() !== new Date(son - GUN).getUTCFullYear();
    const bugun = gun(new Date());

    const tonlar = [...new Set(satirlar.flatMap(s => s.parcalar?.map(p => p.ton) ?? (s.ilk && s.son ? [s.ton ?? 'plan'] : [])))];
    const aralik = (ilk: string | Date, bitis: string | Date) => {
        const [a, b] = [Math.max(gun(ilk), bas), Math.min(gun(bitis) + GUN, son)];
        return { left: `${yer(a)}%`, width: `max(8px, ${yer(b) - yer(a)}%)` };
    };

    return (
        <>
        <div className="overflow-x-auto">
            <div className="sm:min-w-[760px]">
                <div className="flex border-b border-slate-200">
                    <div className="w-56 shrink-0 max-sm:hidden" />
                    <div className="relative flex-1 h-8">
                        {aylar.map(a => (
                            <span key={a} className="absolute top-2 text-2xs font-semibold text-slate-500 text-center truncate" style={{ left: `${yer(a)}%`, width: `${yer(ayBasi(a, 1)) - yer(a)}%` }}>
                                {new Date(a).toLocaleDateString('tr-TR', { month: 'short', timeZone: 'UTC', ...(birdenCokYil ? { year: '2-digit' } : {}) })}
                            </span>
                        ))}
                    </div>
                </div>
                {satirlar.map(s => {
                    const parcalar = s.parcalar ?? (s.ilk && s.son ? [{ ad: '', ilk: s.ilk, son: s.son, ton: s.ton ?? 'plan' }] : []);
                    const sirali = siralar(parcalar);
                    return (
                        <div key={s.id} className={clsx('flex items-center max-sm:flex-col max-sm:items-stretch border-b border-slate-100 last:border-0', s.onClick && 'cursor-pointer hover:bg-slate-50')} onClick={s.onClick}>
                            <div className="w-56 min-w-0 shrink-0 py-2 pr-4 max-sm:w-full max-sm:pb-0">
                                <OverflowTooltip content={s.ad} className="text-xs font-semibold text-slate-800 block truncate">{s.ad}</OverflowTooltip>
                                {s.alt && <span className="text-2xs text-slate-500 block truncate">{s.alt}</span>}
                            </div>
                            <div className="relative min-h-[44px] flex-1 self-stretch max-sm:min-h-[32px]">
                                {aylar.slice(1).map(a => <span key={a} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: `${yer(a)}%` }} />)}
                                {bugun >= bas && bugun < son && <span className="absolute inset-y-0 w-px bg-red-400" style={{ left: `${yer(bugun)}%` }} />}
                                {sirali.length ? (
                                    <div className="flex h-full flex-col justify-center gap-1 py-2">
                                        {sirali.map((sira, i) => (
                                            <div key={i} className="relative h-4">
                                                {sira.map(p => (
                                                    <div key={`${p.ad}${p.ilk}`} className="absolute inset-y-0" style={aralik(p.ilk, p.son)}>
                                                        <Tooltip content={[p.ad, `${formatDate(p.ilk)} - ${formatDate(p.son)}`].filter(Boolean).join(', ')}>
                                                            <span className={clsx('block h-4 w-full rounded', TON[p.ton][0])} />
                                                        </Tooltip>
                                                    </div>
                                                ))}
                                            </div>
                                        ))}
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
            {bugun >= bas && bugun < son && <span className="inline-flex items-center gap-1.5"><span className="w-px h-3 bg-red-400" />Bugün</span>}
        </div>
        </>
    );
}
