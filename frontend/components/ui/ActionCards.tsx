import Link from 'next/link';
import { ArrowRight, type LucideIcon } from 'lucide-react';

const RENK = {
    gri: 'bg-slate-700',
    kirmizi: 'bg-rose-600',
    mavi: 'bg-blue-600',
    mor: 'bg-purple-600',
    turuncu: 'bg-amber-700',
    yesil: 'bg-emerald-700',
} as const;

export interface AksiyonKarti {
    ad: string;
    aciklama: string;
    sayi: number;
    yol: string;
    renk: keyof typeof RENK;
    Ikon: LucideIcon;
    /** Açıklamanın önünde vurgulanan metin, örneğin "2 Geciken" */
    vurgu?: string;
}

/** Ana panellerde bekleyen işlerin sayısını gösteren ve ilgili listeye götüren kartlar. */
export default function ActionCards({ kartlar }: { kartlar: AksiyonKarti[] }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {kartlar.map(({ ad, aciklama, sayi, yol, renk, Ikon, vurgu }) => (
                <Link key={ad} href={yol} className={`group rounded-xl p-4 min-h-[110px] flex flex-col justify-between text-white transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 ${RENK[renk]}`}>
                    <div className="flex justify-between items-start">
                        <span className="text-3xl font-bold tabular-nums">{sayi}</span>
                        <span className="p-1.5 bg-parlak/20 rounded-lg"><Ikon size={20} /></span>
                    </div>
                    <div>
                        <h4 className="font-bold text-base text-white mb-0.5">{ad}</h4>
                        <p className="text-white/90 text-xs mb-2 leading-tight">
                            {vurgu && <span className="font-bold bg-parlak/20 px-1 py-0.5 rounded mr-1.5">{vurgu}</span>}
                            {aciklama}
                        </p>
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                            Görüntüle <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" />
                        </span>
                    </div>
                </Link>
            ))}
        </div>
    );
}
