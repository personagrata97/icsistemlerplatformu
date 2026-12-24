import { BadgeCheck, Building2, Contact, Mail, Phone } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import { formatPhone, getPhotoUrl } from '@/lib/format-utils';
import type { Bilgilerim } from '@/lib/profile-api';

/** Kişinin adı, birimi ve iletişim bilgileri; boş bilgi gösterilmez. */
export default function KisiKarti({ kisi }: { kisi: Bilgilerim }) {
    const foto = getPhotoUrl(kisi.photoUrl ?? undefined);
    const bilgiler = [
        [Building2, kisi.department], [Contact, kisi.registerNumber && `Sicil ${kisi.registerNumber}`], [Mail, kisi.email], [Phone, kisi.phoneNumber && formatPhone(kisi.phoneNumber)], [BadgeCheck, kisi.kidem && `Kıdem ${kisi.kidem}`],
    ] as const;
    return (
        <div className="card flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-lg font-bold text-primary">
                    {foto ? <img src={foto} alt="" className="h-full w-full object-cover" /> : kisi.displayName.split(' ').filter(Boolean).map(s => s[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR')}
                </div>
                <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">{kisi.displayName}{kisi.title && <span className="ml-2 text-sm font-medium text-slate-500">{kisi.title}</span>}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        {bilgiler.map(([Simge, metin], i) => metin && <span key={i} className="inline-flex items-center gap-1.5"><Simge size={14} className="shrink-0 text-slate-400" />{metin}</span>)}
                    </div>
                </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">{kisi.roller.map(r => <Badge key={r} variant="gray" size="sm">{r}</Badge>)}</div>
        </div>
    );
}
