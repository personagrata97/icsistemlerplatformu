'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import IzinKarari from '@/components/shared/IzinKarari';
import IzinPenceresi from '@/components/shared/IzinPenceresi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import TruncatedText from '@/components/ui/TruncatedText';
import type { EkipUyesi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { IZIN, izinApi, izinBekliyor, type EkipIzni } from '@/lib/izin-api';

/** Yöneticinin bir personelin izinlerini gördüğü, eklediği, onayladığı ya da reddettiği liste */
export default function KisiIzinleri({ kisi, vekiller }: { kisi: EkipUyesi; vekiller: EkipUyesi[] }) {
    const { showToast } = useToast();
    const [izinler, setIzinler] = useState<EkipIzni[] | null>(null);
    const [girilen, setGirilen] = useState<EkipIzni | 'yeni' | null>(null);
    const [secili, setSecili] = useState<EkipIzni | null>(null);
    const yukle = useCallback(async () => {
        try { setIzinler(await izinApi.kisinin(kisi.id)); } catch (e) { setIzinler([]); showToast(getUserErrorMessage(e, 'İzinler okunamadı.'), 'error'); }
    }, [kisi.id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const gecerli = (i: EkipIzni) => izinBekliyor(i.status) || i.status === IZIN.ONAYLI;

    return (
        <>
            <DataTable
                title="İzinler" icon={Calendar} data={izinler ?? []} loading={!izinler} rowKey="id" paginated itemsPerPage={10} emptyTitle="İzin kaydı yok"
                rightElement={kisi.isActive && <Button size="sm" leftIcon={<Plus size={16} />} onClick={() => setGirilen('yeni')}>Yeni İzin</Button>}
                columns={[
                    { key: 'type', header: 'İzin Türü', sortable: true, align: 'left', render: i => i.type },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: i => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                    { key: 'workdays', header: 'İş Günü', sortable: true, render: i => i.workdays },
                    { key: 'proxyUser', header: 'Vekil', render: i => i.proxyUser?.displayName ?? '-' },
                    { key: 'status', header: 'Durum', sortable: true, render: i => <StatusBadge value={i.status} size="sm" /> },
                    { key: 'managerNote', header: 'Yönetici Notu', render: i => <TruncatedText text={i.managerNote ?? '-'} /> },
                    {
                        key: 'actions', render: i => (
                            <TableActions items={[
                                { islem: 'degerlendir', hidden: !izinBekliyor(i.status), onClick: () => setSecili(i) },
                                { islem: 'incele', hidden: izinBekliyor(i.status) || i.status === IZIN.ONAYLI, onClick: () => setSecili(i) },
                                { islem: 'duzenle', hidden: !gecerli(i), onClick: () => setGirilen(i) },
                                { islem: 'iptalEt', hidden: i.status !== IZIN.ONAYLI, onClick: () => setSecili(i) },
                            ]} />
                        ),
                    },
                ]}
            />
            {girilen && (
                <IzinPenceresi
                    izin={girilen === 'yeni' ? undefined : girilen} kisi={kisi.displayName} vekiller={vekiller} onKapat={() => setGirilen(null)}
                    kaydet={async izin => {
                        if (girilen === 'yeni') await izinApi.ekle(kisi.id, izin); else await izinApi.duzenle(girilen.id, izin);
                        showToast('İzin kaydedildi.', 'success');
                        await yukle();
                    }}
                />
            )}
            {secili && <IzinKarari izin={secili} kisi={kisi.displayName} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </>
    );
}
