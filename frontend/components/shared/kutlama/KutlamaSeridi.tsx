'use client';

import { useEffect, useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import { Avatar } from '@/components/ui/PersonCell';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, getPhotoUrl } from '@/lib/format-utils';
import { kutlamaApi, type EkipKutlamasi } from '@/lib/kutlama-api';

const konu = (k: EkipKutlamasi) => (k.tur === 'DOGUM_GUNU' ? 'Doğum günü' : k.tur === 'KIDEM' ? `Kurumda ${k.yil}. yılı` : `Terfi: ${k.unvan}`);
const zaman = (gun: string) => {
    const bugun = new Date(), fark = Math.round((Date.UTC(bugun.getFullYear(), bugun.getMonth(), bugun.getDate()) - Date.parse(gun)) / 864e5);
    return fark === 0 ? 'Bugün' : fark === 1 ? 'Dün' : formatDate(gun);
};

/** Aynı birimdeki arkadaşların kutlamaları; kutlama yoksa yer kaplamaz. */
export default function KutlamaSeridi({ modul }: { modul: string }) {
    const { showToast } = useToast();
    const [liste, setListe] = useState<EkipKutlamasi[]>([]);
    const [mesgul, setMesgul] = useState<string | null>(null);
    useEffect(() => { kutlamaApi.oku().then(k => setListe(k.ekip)).catch(() => undefined); }, []);
    if (!liste.length) return null;

    const tebrikEt = async (k: EkipKutlamasi) => {
        setMesgul(k.anahtar);
        try {
            await kutlamaApi.tebrikEt(k.anahtar, modul);
            setListe(l => l.map(x => (x.anahtar === k.anahtar ? { ...x, tebrikEdildi: true } : x)));
            showToast(`Tebriğiniz ${k.kisi.displayName} adlı kişiye iletildi.`, 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Tebriğiniz iletilemedi.'), 'error');
        } finally {
            setMesgul(null);
        }
    };

    return (
        <section aria-label="Kutlamalar" className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><PartyPopper size={18} /></span>
            {liste.map(k => (
                <div key={k.anahtar} className="flex min-w-0 items-center gap-3">
                    <Avatar ad={k.kisi.displayName} foto={getPhotoUrl(k.kisi.photoUrl ?? undefined) || undefined} />
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{k.kisi.displayName}</p>
                        <p className="text-xs text-slate-500">{konu(k)} · {zaman(k.gun)}</p>
                    </div>
                    <Button size="sm" variant="secondary" disabled={k.tebrikEdildi} isLoading={mesgul === k.anahtar} onClick={() => tebrikEt(k)}>{k.tebrikEdildi ? 'Tebrik Edildi' : 'Tebrik Et'}</Button>
                </div>
            ))}
        </section>
    );
}
