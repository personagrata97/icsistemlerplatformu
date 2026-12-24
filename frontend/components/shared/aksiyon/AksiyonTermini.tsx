import DurationText from '@/components/ui/DurationText';
import { AKSIYON_BITTI, type Aksiyon } from '@/lib/aksiyon';
import { formatDate } from '@/lib/format-utils';

function kalanGun(termin: string): number {
    const gun = new Date(termin);
    gun.setHours(0, 0, 0, 0);
    return Math.round((gun.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
}

/** Termin günü; bitmemiş aksiyonda kalan ya da geçen süreyle */
export default function AksiyonTermini({ aksiyon: a }: { aksiyon: Aksiyon }) {
    return (
        <div className="text-xs text-slate-700 tabular-nums whitespace-nowrap space-y-0.5">
            <div>{formatDate(a.terminTarihi)}</div>
            {!AKSIYON_BITTI.includes(a.durum) && <DurationText days={kalanGun(a.terminTarihi)} mode="remaining" />}
        </div>
    );
}
