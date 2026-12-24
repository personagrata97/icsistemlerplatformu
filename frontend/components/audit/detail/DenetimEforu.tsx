'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import EforPenceresi from '@/components/shared/EforPenceresi';
import EforTablosu from '@/components/shared/EforTablosu';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { eforApi, saatYaz, type Efor, type EforDenetimi } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Denetime yazılan efor. Ekip üyesi kendi kayıtlarını, gözetim sorumlusu ve ekip yöneticisi hepsini görür. */
export default function DenetimEforu({ denetim }: { denetim: EforDenetimi }) {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [veri, setVeri] = useState<{ kayitlar: Efor[]; herkes: boolean; yazabilir: boolean } | null>(null);
    const [yeni, setYeni] = useState(false);
    const yukle = useCallback(async () => {
        try { setVeri(await eforApi.denetimin(denetim.id)); } catch (e) { showToast(getUserErrorMessage(e, 'Efor kayıtları okunamadı.'), 'error'); }
    }, [denetim.id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const toplam = (veri?.kayitlar ?? []).reduce((t, e) => t + e.hours, 0);

    return (
        <>
            <EforTablosu
                modul="audit" baslik={veri && !veri.herkes ? 'Bu Denetimdeki Eforum' : 'Efor'} kayitlar={veri?.kayitlar ?? null} denetimler={[]} denetim={denetim} kullaniciId={user?.id} kisili={veri?.herkes} onDegisti={yukle}
                sag={
                    <>
                        {toplam > 0 && <span className="text-sm text-slate-500">Toplam <strong className="tabular-nums text-slate-900">{saatYaz(toplam)}</strong></span>}
                        {veri?.yazabilir && <Button size="sm" leftIcon={<Plus size={16} />} onClick={() => setYeni(true)}>Yeni Efor</Button>}
                    </>
                }
            />
            {yeni && <EforPenceresi modul="audit" denetimler={[]} denetim={denetim} onKapat={() => setYeni(false)} onDegisti={yukle} />}
        </>
    );
}
