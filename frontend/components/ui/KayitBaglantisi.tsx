import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import CodeBadge from './CodeBadge';

interface KayitBaglantisiProps {
    href: string;
    kod?: string | null;
    ad: string;
    className?: string;
}

/** Bir kayıttan bağlı olduğu öteki kayda (denetim, bulgu, test adımı) geçiş. Sistemdeki tek görünümü budur. */
export default function KayitBaglantisi({ href, kod, ad, className = '' }: KayitBaglantisiProps) {
    return (
        <Link href={href} className={`group/kayit inline-flex max-w-full min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${className}`}>
            {kod && <span className="shrink-0"><CodeBadge code={kod} size="sm" className="transition-colors group-hover/kayit:border-primary/40 group-hover/kayit:text-primary" /></span>}
            <span className="min-w-0 break-words font-medium text-slate-800 transition-colors group-hover/kayit:text-primary">{ad}</span>
            <ChevronRight size={14} className="shrink-0 text-slate-400 transition-colors group-hover/kayit:text-primary" />
        </Link>
    );
}
