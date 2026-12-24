'use client';

import { useCallback, useEffect, useState } from 'react';
import { PenTool } from 'lucide-react';
import { useToast } from '@/components/Toast';
import ImzaListesi from '@/components/shared/ImzaListesi';
import ImzaPenceresi from '@/components/shared/ImzaPenceresi';
import Button from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import { DENETIM } from '@/lib/denetim-durumu';
import { getUserErrorMessage } from '@/lib/error-utils';
import { imzaApi, type BelgeImzasi } from '@/lib/imza-api';

/** Tamamlanan denetimin rapor imzaları. Müdür onayıyla kendiliğinden açılır; açılmamışsa buradan açılır. */
export default function RaporImzalari({ denetim, onIndir, onDurum }: { denetim: { id: string; status: string }; onIndir: () => Promise<unknown>; onDurum?: (belge: BelgeImzasi | null) => void }) {
    const { showToast } = useToast();
    const [belge, setBelge] = useState<BelgeImzasi | null | undefined>(undefined);
    const [acik, setAcik] = useState(false);
    const [mesgul, setMesgul] = useState(false);
    const tamam = denetim.status === DENETIM.TAMAMLANDI;

    const yukle = useCallback(async () => {
        if (!tamam) return;
        try { setBelge(await imzaApi.denetim(denetim.id)); } catch (e) { showToast(getUserErrorMessage(e, 'İmza durumu yüklenemedi.'), 'error'); }
    }, [denetim.id, tamam, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useEffect(() => { if (belge !== undefined) onDurum?.(belge); }, [belge, onDurum]);

    const imzayaAc = async () => {
        setMesgul(true);
        try {
            setBelge(await imzaApi.denetimiAc(denetim.id));
            showToast('Rapor imzaya açıldı.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Rapor imzaya açılamadı.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    if (!tamam || belge === undefined || belge?.yontem === 'DISARIDA') return null;
    return (
        <SectionCard
            title="Rapor İmzaları" icon={<PenTool size={16} />}
            actions={belge ? belge.imzalayabilir && <Button size="sm" leftIcon={<PenTool size={14} />} onClick={() => setAcik(true)}>İmzala</Button>
                : <Button size="sm" yetki="AUDIT:AUDIT_APPROVE" isLoading={mesgul} onClick={imzayaAc}>İmzaya Aç</Button>}
        >
            {belge ? <ImzaListesi belge={belge} onDegisti={yukle} /> : <p className="text-sm text-slate-500">Rapor imzaya açılmadı.</p>}
            {acik && belge && <ImzaPenceresi belge={belge} onAc={onIndir} onKapat={() => setAcik(false)} onDegisti={yukle} />}
        </SectionCard>
    );
}
