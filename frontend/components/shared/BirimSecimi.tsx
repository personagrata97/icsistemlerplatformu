'use client';

import { useEffect, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import { organizationApi } from '@/lib/organization-api';

/** Organizasyon yapısındaki birimlerden seçim; kapanmış birimin adı da seçili kalır. */
export default function BirimSecimi({ value, onChange, label = 'Birim', required }: { value: string; onChange: (birim: string) => void; label?: string; required?: boolean }) {
    const [birimler, setBirimler] = useState<string[]>([]);
    useEffect(() => {
        organizationApi.getUnits().then((l: { name: string; isActive: boolean }[]) => setBirimler(l.filter(b => b.isActive).map(b => b.name)));
    }, []);
    return (
        <CustomSelect
            label={label} required={required} showSearch value={value} onChange={v => onChange(String(v))} placeholder="Birim seçin"
            options={[...new Set([...birimler, ...(value ? [value] : [])])].map(b => ({ value: b, label: b }))}
        />
    );
}
