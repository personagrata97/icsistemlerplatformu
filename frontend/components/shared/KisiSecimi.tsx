'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import { ekipApi, type EkipKisisi, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { KapaliNeden } from '@/lib/kapali';

interface KisiSecimiProps {
    modul?: EkipModulu;
    label: string;
    value: string | string[];
    onChange: (kisi: string | string[]) => void;
    coklu?: boolean;
    /** Listede gösterilmeyecek kişiler */
    haric?: string[];
    /** Seçilemeyen kişiler ve nedeni */
    engeller?: Record<string, string>;
    placeholder?: string;
    required?: boolean;
    disabled?: KapaliNeden;
}

const buyukBasla = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

/** Modül ekibinden görevlendirilecek kişi seçimi. Pasif personel yalnızca önceden seçilmişse görünür. */
export default function KisiSecimi({ modul = 'audit', value, onChange, coklu, haric = [], engeller = {}, placeholder = 'Kişi seçin', ...alan }: KisiSecimiProps) {
    const { showToast } = useToast();
    const [kisiler, setKisiler] = useState<EkipKisisi[] | null>(null);
    useEffect(() => {
        let acik = true;
        ekipApi.kisiler(modul).then(k => acik && setKisiler(k)).catch(e => { if (acik) { setKisiler([]); showToast(getUserErrorMessage(e, 'Personel listesi okunamadı.'), 'error'); } });
        return () => { acik = false; };
    }, [modul, showToast]);
    const secili = [value].flat();
    return (
        <CustomSelect
            {...alan} isMulti={coklu} showSearch value={value} onChange={onChange} disabled={alan.disabled} bekle={!kisiler} placeholder={kisiler ? placeholder : 'Yükleniyor...'}
            options={(kisiler ?? []).filter(k => (k.isActive || secili.includes(k.id)) && !haric.includes(k.id)).map(k => ({ value: k.id, label: k.displayName, subtitle: engeller[k.id] ? buyukBasla(engeller[k.id]) : k.title ?? undefined, disabled: !!engeller[k.id] && !secili.includes(k.id) && buyukBasla(engeller[k.id]) }))}
        />
    );
}
