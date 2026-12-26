import Link from 'next/link';
import Alert from '@/components/ui/Alert';
import AyarSatiri from '@/components/settings/AyarSatiri';
import { useAuth } from '@/context/AuthContext';

export interface Alicilar { kime: string[]; bilgi: string[]; /** Adres yoksa nedeni */ eksik: string | null }

/** Gönderimden önce e-postanın kime gideceği; adres yoksa nedeni ve düzeltileceği yer. */
export default function GonderimBilgisi({ alicilar: { kime, bilgi, eksik }, acik, onDegis, kapaliyken }: { alicilar: Alicilar; acik?: boolean; onDegis?: (acik: boolean) => void; kapaliyken: string }) {
    const organizasyon = useAuth().yetkili('ADMIN:ORG_MANAGE');
    if (eksik) {
        return (
            <Alert
                variant="warning" size="sm" title="E-posta gönderilemeyecek" description={`${eksik} ${kapaliyken}${organizasyon ? '' : ' Adresleri sistem yöneticisi Organizasyon Yapısı ekranından tanımlar.'}`}
                action={organizasyon && <Link href="/settings/organization" className="text-sm font-semibold text-primary hover:underline">Organizasyon Yapısı</Link>}
            />
        );
    }
    return (
        <div className="rounded-xl border border-slate-200 px-4 py-3 text-sm">
            {onDegis && <AyarSatiri ad="E-postayla gönder" acik={!!acik} onDegis={onDegis} />}
            {onDegis && !acik ? <p className="text-slate-500">{kapaliyken}</p> : (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 [overflow-wrap:anywhere]">
                    <dt className="text-slate-500">Kime</dt><dd className="text-slate-800">{kime.join(', ')}</dd>
                    {bilgi.length > 0 && <><dt className="text-slate-500">Bilgi</dt><dd className="text-slate-800">{bilgi.join(', ')}</dd></>}
                </dl>
            )}
        </div>
    );
}
