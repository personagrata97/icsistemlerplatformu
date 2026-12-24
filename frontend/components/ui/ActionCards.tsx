import Link from 'next/link';
import Badge from './Badge';
import { ANLAM, type Anlam } from '@/lib/anlam';
import type { LucideIcon } from 'lucide-react';

export interface AksiyonKarti {
    ad: string;
    aciklama: string;
    sayi: number;
    yol: string;
    /** Sayının anlamı; sıfırsa kart gri görünür */
    anlam: Anlam;
    Ikon: LucideIcon;
    /** Açıklamanın önünde vurgulanan metin, örneğin "2 Geciken" */
    vurgu?: string;
}

/** Ana panellerde bekleyen işlerin sayısını gösteren ve ilgili listeye götüren kartlar. */
export default function ActionCards({ kartlar }: { kartlar: AksiyonKarti[] }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {kartlar.map(({ ad, aciklama, sayi, yol, anlam, Ikon, vurgu }) => {
                const renk = ANLAM[sayi ? anlam : 'neutral'];
                return (
                    <Link key={ad} href={yol} className={`group flex items-start gap-3 rounded-xl border bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${renk.kenar} ${renk.halka}`}>
                        <span className={`shrink-0 rounded-lg p-2 ${renk.simge}`}><Ikon size={18} /></span>
                        <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-semibold text-slate-800">{ad}</h4>
                            <p className="mt-0.5 text-xs leading-snug text-slate-500">{aciklama}</p>
                            {vurgu && <Badge variant="danger" size="sm" className="mt-1.5">{vurgu}</Badge>}
                        </div>
                        <span className={`text-2xl font-bold tabular-nums ${sayi ? renk.yazi : 'text-slate-400'}`}>{sayi}</span>
                    </Link>
                );
            })}
        </div>
    );
}
