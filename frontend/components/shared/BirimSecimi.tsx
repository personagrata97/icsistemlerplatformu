'use client';

import { useEffect, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import { organizationApi, type Birim } from '@/lib/organization-api';

/** Organizasyon yapısındaki birimlerden seçim; bağlı olduğu birim altında yazar, pasif birimin adı da seçili kalır. */
export default function BirimSecimi({ value, onChange, label = 'Birim', required }: { value: string; onChange: (birim: string) => void; label?: string; required?: boolean }) {
    const [birimler, setBirimler] = useState<Birim[]>([]);
    useEffect(() => { organizationApi.birimler().then(setBirimler).catch(() => setBirimler([])); }, []);
    const secilebilir = birimler.filter(b => b.isActive || b.name === value), ustu = (b: Birim) => birimler.find(x => x.id === b.parentId)?.name;
    return (
        <CustomSelect
            label={label} required={required} showSearch value={value} onChange={v => onChange(String(v))} placeholder="Birim seçin"
            options={[...secilebilir.map(b => ({ value: b.name, label: b.name, subtitle: b.isActive ? ustu(b) : 'Pasif' })), ...(value && !secilebilir.some(b => b.name === value) ? [{ value, label: value }] : [])]}
        />
    );
}
