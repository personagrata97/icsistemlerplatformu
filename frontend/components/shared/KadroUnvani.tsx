'use client';

import { useEffect, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import type { EkipModulu } from '@/lib/ekip-api';
import { organizationApi } from '@/lib/organization-api';

/** Modülün Ayarlar'da tanımlı ünvanları; listeden kaldırılmış eski ünvan da seçili kalır. */
export default function KadroUnvani({ modul, value, onChange, label = 'Ünvan', required }: { modul: EkipModulu; value: string; onChange: (unvan: string) => void; label?: string; required?: boolean }) {
    const [unvanlar, setUnvanlar] = useState<string[]>([]);
    useEffect(() => {
        organizationApi.getTitles(modul).then((l: { name: string; isActive: boolean }[]) => setUnvanlar(l.filter(t => t.isActive).map(t => t.name)));
    }, [modul]);
    return (
        <CustomSelect
            label={label} required={required} value={value} onChange={v => onChange(String(v))} placeholder="Ünvan seçin"
            options={[...new Set([...unvanlar, ...(value ? [value] : [])])].map(t => ({ value: t, label: t }))}
        />
    );
}
