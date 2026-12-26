'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { List } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { listeApi, type ListeSatiri } from '@/lib/listeler-api';
import { ayarModulu } from '@/lib/navigation';

const modulAdi = (l: ListeSatiri) => ayarModulu(l.modul);

export default function ListelerSayfasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const [listeler, setListeler] = useState<ListeSatiri[] | null>(null);
    const yukle = useCallback(async () => {
        try {
            setListeler(await listeApi.listeler());
        } catch (e) {
            setListeler(l => l ?? []);
            showToast(getUserErrorMessage(e, 'Listeler okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const liste = useListe(listeler ?? [], { ara: { liste: l => l.ad }, suzgec: { modul: { deger: modulAdi } }, yenile: yukle });
    const ac = (l: ListeSatiri) => router.push(`/settings/lists/${l.kod}`);
    return (
        <div>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<ListeSatiri>
                data={liste.satirlar} rowKey="kod" loading={!listeler} onRowClick={ac} emptyIcon={List} emptyTitle="Liste yok" itemUnit="liste" {...liste.tablo}
                columns={[
                    { key: 'ad', header: 'Liste', grow: true, align: 'left', sortable: true, baslik: true, render: l => <div className="min-w-[240px]"><p className="cell-title">{l.ad}</p><p className="cell-subtitle">{l.aciklama}</p></div> },
                    { key: 'modul', header: 'Modül', width: '190px', sortable: true, render: modulAdi },
                    { key: 'secenek', header: 'Etkin Seçenek', width: '140px', align: 'right', sortable: true },
                    { key: 'pasif', header: 'Pasif', width: '100px', align: 'right', sortable: true },
                    { key: 'actions', render: l => <TableActions items={[{ islem: 'incele', onClick: () => ac(l) }]} /> },
                ]}
            />
        </div>
    );
}
