'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { YanitBirimi } from '@/lib/risk-uyari';

export interface BirimKisi { birim: string; kisiId: string | null }

/** Kaydın iletileceği birim ve isteğe bağlı sorumlu kişi. Yanıt verecek kullanıcısı olmayan birim seçilemez. */
export default function BirimKisiSecimi({ oku, value, kisiZorunlu, className = 'space-y-4', onChange }: { oku: () => Promise<YanitBirimi[]>; value: BirimKisi; kisiZorunlu?: boolean; className?: string; onChange: (secim: BirimKisi) => void }) {
    const { showToast } = useToast();
    const [birimler, setBirimler] = useState<YanitBirimi[] | null>(null);

    useEffect(() => {
        oku().then(setBirimler).catch(e => showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'));
    }, [oku, showToast]);

    const kisiler = birimler?.find(b => b.birim === value.birim)?.kisiler ?? [];
    // Seçilebilen birimler önce gelir.
    const sirali = [...(birimler ?? [])].sort((a, b) => Number(b.kisiler.length > 0) - Number(a.kisiler.length > 0));
    return (
        <div className={className}>
            <CustomSelect
                label="Birim" required placeholder={birimler ? 'Birim seçin' : 'Birimler yükleniyor...'} value={value.birim} bekle={!birimler}
                onChange={v => onChange({ birim: String(v ?? ''), kisiId: null })}
                options={sirali.map(b => ({ value: b.birim, label: b.birim, disabled: !b.kisiler.length && 'Yanıt verecek kullanıcı tanımlı değil' }))}
            />
            <CustomSelect
                label="Sorumlu Kişi" required={kisiZorunlu} placeholder="Kişi seçin" value={value.kisiId ?? ''} disabled={!value.birim && 'Önce birim seçin.'}
                onChange={v => onChange({ ...value, kisiId: v ? String(v) : null })}
                options={[...(kisiZorunlu ? [] : [{ value: '', label: 'Birimin bütün yetkilileri' }]), ...kisiler.map(k => ({ value: k.id, label: k.ad, subtitle: k.unvan ?? undefined }))]}
            />
        </div>
    );
}
