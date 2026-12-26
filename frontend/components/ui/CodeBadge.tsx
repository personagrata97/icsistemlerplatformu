import KopyalaDugmesi from '@/components/ui/KopyalaDugmesi';
import OverflowTooltip from '@/components/ui/OverflowTooltip';

interface CodeBadgeProps {
    code: string | undefined | null;
    size?: 'sm' | 'md';
    className?: string;
    /** Kayıt sayfasının başındaki numarada verilir ("Bulgu No"); yanına kopyalama düğmesi gelir. Tablolarda kullanılmaz. */
    kopyala?: string;
}

/** Kayıt numarası ve kodların (denetim no, bulgu no, kontrol kodu, takip kodu...) tek görünümü. */
export default function CodeBadge({ code, size = 'md', className = '', kopyala }: CodeBadgeProps) {
    const metin = code?.trim();
    if (!metin || metin === '-') return <span data-bos="" className="text-slate-400">-</span>;
    const rozet = (
        <OverflowTooltip content={metin} className="inline-flex !w-fit max-w-full">
            <span className={`inline-block w-fit max-w-full truncate whitespace-nowrap rounded border border-slate-200 bg-slate-100 font-semibold tabular-nums text-slate-700 ${size === 'sm' ? 'px-1.5 py-0.5 text-2xs' : 'px-2 py-1 text-xs'} ${className}`}>
                {metin}
            </span>
        </OverflowTooltip>
    );
    return kopyala ? <span className="inline-flex max-w-full items-center gap-0.5">{rozet}<KopyalaDugmesi deger={metin} ad={kopyala} /></span> : rozet;
}
