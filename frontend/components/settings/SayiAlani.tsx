'use client';

import { useEffect, useState } from 'react';
import FormInput from '@/components/ui/FormInput';

/** Alt ve üst sınırı olan tam sayı. Alan yazarken boş kalabilir; çıkınca sınırların içine alınır. */
export default function SayiAlani({ ad, gizliAd, birim, enAz, enCok, deger, onDegis, aciklama, className }: {
    ad: string; gizliAd?: boolean; birim?: string; enAz: number; enCok: number; deger: number; onDegis: (deger: number) => void; aciklama?: string; className?: string;
}) {
    const [metin, setMetin] = useState(String(deger));
    useEffect(() => { setMetin(String(deger)); }, [deger]);
    const sinirla = (m: string) => Math.min(enCok, Math.max(enAz, parseInt(m, 10) || 0));
    const alan = (
        <FormInput
            label={gizliAd ? undefined : birim ? `${ad} (${birim})` : ad} aria-label={gizliAd ? ad : undefined} type="number" min={enAz} max={enCok} inputClassName={gizliAd ? "tabular-nums text-center" : "tabular-nums"}
            helperText={aciklama} value={metin}
            onChange={e => { setMetin(e.target.value); const n = Number(e.target.value); if (e.target.value && Number.isInteger(n) && n >= enAz && n <= enCok) onDegis(n); }}
            onBlur={() => { const n = metin.trim() ? sinirla(metin) : deger; setMetin(String(n)); if (n !== deger) onDegis(n); }}
        />
    );
    return className ? <div className={className}>{alan}</div> : alan;
}
