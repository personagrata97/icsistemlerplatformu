'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarDays } from 'lucide-react';
import IzinKarari from '@/components/shared/IzinKarari';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { izinApi, izinBekliyor, type EkipIzni, type IzinModulu } from '@/lib/izin-api';

/** Modül yöneticisinin gördüğü izin listesi: önce karar bekleyenler, sonra süren ve yaklaşan izinler */
export default function EkipIzinleri({ modul }: { modul: IzinModulu }) {
    const { showToast } = useToast();
    const [izinler, setIzinler] = useState<EkipIzni[] | null>(null);
    const [secili, setSecili] = useState<EkipIzni | null>(null);
    const yukle = useCallback(async () => {
        try { setIzinler(await izinApi.ekip(modul)); } catch (e) { setIzinler([]); showToast(getUserErrorMessage(e, 'Ekibin izinleri okunamadı.'), 'error'); }
    }, [modul, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    // Bildirimden ya da iş listesinden gelince talep kendiliğinden açılır.
    const istenen = useSearchParams().get('izin');
    const acilan = useRef<string | null>(null);
    useEffect(() => {
        if (!istenen || !izinler || acilan.current === istenen) return;
        acilan.current = istenen;
        setSecili(izinler.find(i => i.id === istenen) ?? null);
    }, [istenen, izinler]);

    return (
        <>
            <DataTable
                title="Ekibin İzinleri" icon={CalendarDays} loading={!izinler} data={izinler ?? []} rowKey="id" paginated itemsPerPage={10} onRowClick={setSecili}
                emptyTitle="Bekleyen talep ya da yaklaşan izin yok" emptyDescription=""
                columns={[
                    { key: 'user', header: 'Personel', align: 'left', render: i => <PersonCell name={i.user.displayName} title={i.user.title ?? undefined} foto={i.user.photoUrl} size="sm" /> },
                    { key: 'type', header: 'İzin Türü', render: i => i.type },
                    { key: 'startDate', header: 'Tarih', render: i => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                    { key: 'workdays', header: 'İş Günü', render: i => i.workdays },
                    { key: 'proxyUser', header: 'Vekil', render: i => i.proxyUser?.displayName ?? '-' },
                    { key: 'status', header: 'Durum', render: i => <StatusBadge value={i.status} size="sm" /> },
                    { key: 'actions', render: i => <TableActions items={[{ islem: izinBekliyor(i.status) ? 'degerlendir' : 'incele', onClick: () => setSecili(i) }]} /> },
                ]}
            />
            {secili && <IzinKarari izin={secili} kisi={secili.user.displayName} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </>
    );
}
