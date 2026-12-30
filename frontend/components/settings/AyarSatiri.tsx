import Switch from '@/components/ui/Switch';
import type { KapaliNeden } from '@/lib/kapali';

/** Açılıp kapanan kural: solda ne olduğu, sağda anahtarı */
export default function AyarSatiri({ ad, aciklama, acik, onDegis, disabled }: { ad: string; aciklama?: string; acik: boolean; onDegis: (acik: boolean) => void; disabled?: KapaliNeden }) {
    return (
        <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 text-sm">
                <span className="font-medium text-slate-800">{ad}</span>
                {aciklama && <span className="mt-0.5 block text-xs text-slate-500">{aciklama}</span>}
            </div>
            <Switch checked={acik} onChange={onDegis} ariaLabel={ad} disabled={disabled} />
        </div>
    );
}
