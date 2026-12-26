'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { epostaApi, type MetinSatiri } from '@/lib/eposta-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ayarModulu } from '@/lib/navigation';

const turAdi = (m: MetinSatiri) => (m.tur === 'YAZI' ? 'Yazı' : 'E-posta');
const modulAdi = (m: MetinSatiri) => ayarModulu(m.modul);

export default function EpostaMetinleri() {
    const router = useRouter();
    const { showToast } = useToast();
    const [metinler, setMetinler] = useState<MetinSatiri[] | null>(null);
    const yukle = useCallback(async () => {
        try {
            setMetinler(await epostaApi.metinler());
        } catch (e) {
            setMetinler(m => m ?? []);
            showToast(getUserErrorMessage(e, 'Metinler okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const liste = useListe(metinler ?? [], { ara: { metin: m => m.ad, aciklama: m => m.aciklama }, suzgec: { modul: { deger: modulAdi }, tur: { deger: turAdi } }, yenile: yukle });
    const ac = (m: MetinSatiri) => router.push(`/settings/emails/${m.kod}`);
    return (
        <div>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<MetinSatiri>
                data={liste.satirlar} rowKey="kod" loading={!metinler} onRowClick={ac} emptyIcon={FileText} emptyTitle="Metin yok" itemUnit="metin" {...liste.tablo}
                columns={[
                    { key: 'ad', header: 'Metin', grow: true, align: 'left', sortable: true, baslik: true, render: m => <div className="min-w-[260px]"><p className="cell-title">{m.ad}</p><p className="cell-subtitle whitespace-normal">{m.aciklama}</p></div> },
                    { key: 'modul', header: 'Modül', width: '180px', sortable: true, render: modulAdi },
                    { key: 'tur', header: 'Tür', width: '130px', sortable: true, render: m => <Badge variant="gray" size="sm">{turAdi(m)}</Badge> },
                    { key: 'degisti', header: 'Metnin Kaynağı', width: '150px', sortable: true, render: m => (m.degisti ? 'Kurumun metni' : 'Varsayılan') },
                    { key: 'acik', header: 'Durum', width: '120px', sortable: true, render: m => <StatusBadge value={m.acik ? 'Aktif' : 'Pasif'} /> },
                    { key: 'actions', render: m => <TableActions items={[{ islem: 'duzenle', onClick: () => ac(m) }]} /> },
                ]}
            />
        </div>
    );
}
