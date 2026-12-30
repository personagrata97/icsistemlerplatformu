'use client';

import { useState } from 'react';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import { BEYAN } from '@/lib/beyan-api';
import type { DenetimAkisi } from '@/lib/audit-api';
import BeyanPenceresi from './BeyanPenceresi';

/** Ekip üyesinin denetim sayfasında gördüğü beyan uyarısı. Geçerli beyanı olana bir şey göstermez. */
export default function DenetimBeyani({ denetim, beyan, onVerildi }: { denetim: { id: string; ad: string }; beyan: NonNullable<DenetimAkisi['beyan']>; onVerildi: () => void }) {
    const [acik, setAcik] = useState(false);
    if (beyan.durum === BEYAN.GECERLI) return null;
    if (beyan.durum) return <Alert variant="warning" size="sm" title="Bağımsızlık beyanınız inceleniyor" description="Müdür onaylayınca denetimin çalışma sekmeleri açılır." />;
    return (
        <>
            <Alert variant="warning" title="Bu denetim için bağımsızlık beyanınızı verin" description="Çalışma sekmeleri beyanınızdan sonra açılır." action={<Button size="sm" onClick={() => setAcik(true)}>Beyan Ver</Button>} />
            {acik && <BeyanPenceresi denetim={denetim} onKapat={() => setAcik(false)} onVerildi={onVerildi} />}
        </>
    );
}
