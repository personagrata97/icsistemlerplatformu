'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Workflow } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { akisApi, type AkisSatiri } from '@/lib/is-akisi-api';
import { MODULLER } from '@/lib/navigation';

const modulAdi = (a: AkisSatiri) => MODULLER[a.modul].ad;
const eklenen = (a: AkisSatiri) => [a.kural && `${a.kural} genel kural`, a.ekOnay && `${a.ekOnay} ek onay`, a.not && `${a.not} zorunlu not`, a.hatirlatma && `${a.hatirlatma} hatırlatma`].filter(Boolean).join(', ');
const durumu = (a: AkisSatiri) => (a.onayBekliyor ? 'Onay Bekliyor' : eklenen(a) ? 'Değiştirildi' : 'Standart');

export default function IsAkislariSayfasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const [akislar, setAkislar] = useState<AkisSatiri[] | null>(null);
    const yukle = useCallback(async () => {
        try {
            setAkislar(await akisApi.liste());
        } catch (e) {
            setAkislar(a => a ?? []);
            showToast(getUserErrorMessage(e, 'İş akışları okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const cokModul = new Set(akislar?.map(a => a.modul)).size > 1;
    const liste = useListe(akislar ?? [], { ara: { isAkisi: a => a.ad, asama: a => a.asamalar.join(' ') }, suzgec: { ...(cokModul ? { modul: { deger: modulAdi } } : {} as Record<'modul', { deger: typeof modulAdi }>), durum: { deger: durumu } }, yenile: yukle });
    const ac = (a: AkisSatiri) => router.push(`/settings/workflows/${a.kod}`);
    return (
        <div>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<AkisSatiri>
                data={liste.satirlar} rowKey="kod" loading={!akislar} onRowClick={ac} emptyIcon={Workflow} emptyTitle="İş akışı yok" itemUnit="iş akışı" {...liste.tablo}
                columns={[
                    { key: 'ad', header: 'İş Akışı', grow: true, align: 'left', sortable: true, baslik: true, render: a => <div className="min-w-[280px]"><p className="cell-title">{a.ad}</p><p className="cell-subtitle">{a.asamalar.join('\u00a0· ')}</p></div> },
                    ...(cokModul ? [{ key: 'modul', header: 'Modül', width: '180px', sortable: true, render: modulAdi }] : []),
                    { key: 'eklenen', header: 'Yapılan Değişiklikler', width: '230px', align: 'left', sortable: false, render: a => eklenen(a) || '-' },
                    { key: 'degisme', header: 'Son Değişiklik', type: 'datetime', width: '160px', sortable: true },
                    { key: 'onayBekliyor', header: 'Durum', width: '140px', sortable: true, render: a => <StatusBadge value={durumu(a)} /> },
                    { key: 'actions', render: a => <TableActions items={[{ islem: 'incele', onClick: () => ac(a) }]} /> },
                ]}
            />
        </div>
    );
}
