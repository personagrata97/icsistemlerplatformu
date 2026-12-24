import { useEffect, useState } from 'react';
import { auditApi } from '@/lib/audit-api';

type Secim = Parameters<typeof auditApi.uygunOlmayanlar>[0];
const BOS: Record<string, string> = {};

/** Seçilen birimin denetiminde bağımsızlık nedeniyle görev alamayacak kişiler. Okunamazsa liste açık kalır; kuralı kaydederken sunucu da uygular. */
export default function useEkipEngelleri(secim: Partial<Secim> | null): Record<string, string> {
    const [engeller, setEngeller] = useState(BOS);
    const { birimId, tur, baslangic, bitis, auditId } = secim ?? {};
    useEffect(() => {
        setEngeller(BOS);
        if (!birimId || !tur || (baslangic && bitis && baslangic > bitis)) return;
        let guncel = true;
        auditApi.uygunOlmayanlar({ birimId, tur, baslangic, bitis, auditId }).then(l => { if (guncel) setEngeller(Object.fromEntries(l.map(e => [e.userId, e.neden]))); }).catch(() => undefined);
        return () => { guncel = false; };
    }, [birimId, tur, baslangic, bitis, auditId]);
    return engeller;
}
