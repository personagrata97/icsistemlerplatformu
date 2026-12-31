'use client';

import { useState } from 'react';
import { Siren } from 'lucide-react';
import SuphePenceresi from '@/components/shared/SuphePenceresi';
import Button from '@/components/ui/Button';

/** Çalışanın şüphelendiği işlemi MASAK Uyum birimine ilettiği düğme */
export default function SupheBildirDugmesi() {
    const [acik, setAcik] = useState(false);
    return (
        <>
            <Button variant="secondary" leftIcon={<Siren size={16} />} onClick={() => setAcik(true)}>MASAK Uyum&apos;a Bildir</Button>
            {acik && <SuphePenceresi onClose={() => setAcik(false)} />}
        </>
    );
}
