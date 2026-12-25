'use client';

import { useEffect, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import type { EkipModulu } from '@/lib/ekip-api';
import { kadroApi } from '@/lib/organization-api';

/** Modülün ve bütün birimlerin Ayarlar'da tanımlı ünvanları; listeden kaldırılmış eski ünvan da seçili kalır. */
export default function KadroUnvani({ modul, value, onChange, label = 'Ünvan', required }: { modul: EkipModulu; value: string; onChange: (unvan: string) => void; label?: string; required?: boolean }) {
    const [kadro, setUnvanlar] = useState<string[]>([]);
    useEffect(() => {
        kadroApi.liste(modul).then(l => setUnvanlar(l.map(t => t.name))).catch(() => setUnvanlar([]));
    }, [modul]);
    return (
        <CustomSelect
            label={label} required={required} value={value} onChange={v => onChange(String(v))} placeholder="Ünvan seçin"
            options={[...new Set([...kadro, ...(value ? [value] : [])])].map(t => ({ value: t, label: t }))}
        />
    );
}
