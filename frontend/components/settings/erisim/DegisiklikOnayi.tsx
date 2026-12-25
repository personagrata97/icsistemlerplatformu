import React from 'react';
import Alert from '@/components/ui/Alert';
import FormTextarea from '@/components/ui/FormTextarea';
import type { YetkiEtkisi } from '@/lib/erisim-api';

export const GEREKCE_EN_AZ = 10;
/** Onay gereken değişiklikte düğme "Onaya Gönder" olur. */
export const onayDugmesi = (etki: YetkiEtkisi | null, dogrudan: string) => (etki?.onay.length ? 'Onaya Gönder' : dogrudan);

/** Değişikliği kimin onaylayacağı ve gerekçe alanı; yetki değiştiren bütün pencerelerde aynıdır. */
export default function DegisiklikOnayi({ etki, gerekce, onGerekce }: { etki: YetkiEtkisi | null; gerekce: string; onGerekce: (g: string) => void }) {
    return (
        <>
            {!!etki?.onay.length && (
                <Alert
                    size="sm" title="Bu değişiklik onaydan sonra uygulanır"
                    description={etki.onay.map(o => <p key={o.modul}>{o.modul}: {o.kisiler.slice(0, 3).join(', ')}{o.kisiler.length > 3 ? ` ve ${o.kisiler.length - 3} kişi daha` : ''}{o.kisiler.length > 1 ? ' (biri yeterli)' : ''}</p>)}
                />
            )}
            <FormTextarea label="Gerekçe" required rows={2} maxLength={1000} helperText="En az 10 karakter" value={gerekce} onChange={e => onGerekce(e.target.value)} />
        </>
    );
}
