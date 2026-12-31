import { BadgeCheck, Briefcase, Building2, Contact, Mail, Phone } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import type { Kidem } from '@/lib/profile-api';
import { formatPhone } from '@/lib/format-utils';
import FotografAlani from './FotografAlani';

interface KisiKartiProps {
    kisi: { displayName: string; title: string | null; department: string | null; registerNumber: string | null; email: string | null; phoneNumber: string | null; photoUrl: string | null; roller: string[]; kidem?: Kidem };
    /** Fotoğrafı değiştirilebilen kişi: "ben" ya da personelin kimliği */
    fotografSahibi?: string;
    onFotograf?: () => Promise<unknown>;
    /** Bilgileri sayfada ayrıca gösterilen kişide yalnızca adı, ünvanı ve birimi yazılır; rollerin yerini düğmeler alır. */
    islemler?: React.ReactNode;
}

/** Kişinin adı, birimi ve iletişim bilgileri; boş bilgi gösterilmez. */
export default function KisiKarti({ kisi, fotografSahibi, onFotograf, islemler }: KisiKartiProps) {
    const bilgiler = islemler ? [[Building2, kisi.department]] as const : [
        [Building2, kisi.department], [Contact, kisi.registerNumber && `Sicil ${kisi.registerNumber}`], [Mail, kisi.email], [Phone, kisi.phoneNumber && formatPhone(kisi.phoneNumber)], [BadgeCheck, kisi.kidem?.kurumda && `Kurumda ${kisi.kidem.kurumda}`], [Briefcase, kisi.kidem?.toplam && `Toplam deneyim ${kisi.kidem.toplam}`],
    ] as const;
    return (
        <div className="card flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
                <FotografAlani ad={kisi.displayName} fotograf={kisi.photoUrl} sahip={fotografSahibi} onDegisti={onFotograf} />
                <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">{kisi.displayName}{kisi.title && <span className="ml-2 text-sm font-medium text-slate-500">{kisi.title}</span>}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        {bilgiler.map(([Simge, metin], i) => metin && <span key={i} className="inline-flex items-center gap-1.5"><Simge size={14} className="shrink-0 text-slate-400" />{metin}</span>)}
                    </div>
                </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">{islemler ?? kisi.roller.filter(r => r !== kisi.title).map(r => <Badge key={r} variant="gray" size="sm">{r}</Badge>)}</div>
        </div>
    );
}
