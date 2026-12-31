'use client';

import { useState } from 'react';
import { Clock } from 'lucide-react';
import EforPenceresi from '@/components/shared/EforPenceresi';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import Tooltip from '@/components/ui/Tooltip';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import { eforAcik, eforApi, saatYaz, type Efor, type EforDenetimi, type EforModulu } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';

interface EforTablosuProps {
    modul: EforModulu;
    kayitlar: Efor[] | null;
    denetimler: EforDenetimi[];
    /** Tek denetimin eforu gösteriliyorsa denetim sütunu çıkmaz */
    denetim?: EforDenetimi;
    /** Yalnızca kendi kayıtları üzerinde işlem yapabilir */
    kullaniciId?: string;
    /** Başkalarının kayıtları da listeleniyorsa personel sütunu gelir */
    kisili?: boolean;
    baslik: string;
    sag?: React.ReactNode;
    liste?: { searchTerm: string; hasActiveFilters: boolean; onClearFilters: () => void };
    onDegisti: () => void;
}

/** Efor kayıtlarının tek tablosu: Çalışma Alanım'da ve denetim detayında kullanılır */
export default function EforTablosu({ modul, kayitlar, denetimler, denetim, kullaniciId, kisili, baslik, sag, liste, onDegisti }: EforTablosuProps) {
    const { showToast } = useToast();
    const [duzenlenen, setDuzenlenen] = useState<Efor | null>(null);
    const [silinen, setSilinen] = useState<Efor | null>(null);
    const [mesgul, setMesgul] = useState(false);

    const yap = async (is: () => Promise<unknown>, ileti: string, hata: string) => {
        setMesgul(true);
        try {
            await is();
            showToast(ileti, 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, hata), 'error');
        } finally {
            setMesgul(false);
            setSilinen(null);
        }
    };
    const degisir = (e: Efor) => eforAcik(e.status) && (!kullaniciId || e.userId === kullaniciId);

    const sutunlar: Column<Efor>[] = [
        ...(kisili ? [{ key: 'user', header: 'Personel', align: 'left' as const, sortValue: (e: Efor) => e.user?.displayName, render: (e: Efor) => <PersonCell name={e.user?.displayName} title={e.user?.title ?? undefined} foto={e.user?.photoUrl} size="sm" /> }] : []),
        { key: 'date', header: 'Tarih', render: e => <DateDisplay value={e.date} /> },
        { key: 'activityType', header: 'Çalışma Türü' },
        ...(modul === 'audit' && !denetim ? [{ key: 'audit', header: 'Denetim', align: 'left' as const, sortValue: (e: Efor) => e.audit?.title, render: (e: Efor) => (e.audit ? <div className="min-w-[290px]"><KayitBaglantisi href={`/audit/audits/${e.audit.id}`} kod={e.audit.auditCode} ad={e.audit.title} /></div> : '-') }] : []),
        { key: 'description', header: 'Yapılan İş', align: 'left', grow: true, render: e => e.description || '-' },
        { key: 'hours', header: 'Süre', render: e => <span className="whitespace-nowrap">{saatYaz(e.hours)}</span> },
        { key: 'status', header: 'Durum', render: e => (e.managerNote && eforAcik(e.status) ? <Tooltip content={e.managerNote}><span><StatusBadge value={e.status} size="sm" /></span></Tooltip> : <StatusBadge value={e.status} size="sm" />) },
        {
            key: 'actions', render: e => <TableActions items={[
                { islem: 'onayaGonder', onClick: () => yap(() => eforApi.onayaGonder([e.id]), 'Efor onaya gönderildi.', 'Efor onaya gönderilemedi.'), hidden: !degisir(e), bekle: mesgul },
                { islem: 'duzenle', onClick: () => setDuzenlenen(e), hidden: !degisir(e) },
                { islem: 'sil', onClick: () => setSilinen(e), hidden: !degisir(e) },
            ]} />,
        },
    ];

    return (
        <>
            <DataTable
                title={baslik} icon={Clock} rightElement={sag} loading={!kayitlar} data={kayitlar ?? []} rowKey="id" columns={sutunlar} paginated itemsPerPage={10}
                emptyTitle="Efor kaydı yok" emptyDescription="" onRowClick={e => { if (degisir(e)) setDuzenlenen(e); }} {...liste}
            />
            {duzenlenen && <EforPenceresi modul={modul} efor={duzenlenen} denetimler={denetimler} denetim={denetim} onKapat={() => setDuzenlenen(null)} onDegisti={onDegisti} />}
            <ConfirmModal
                isOpen={!!silinen} onClose={() => setSilinen(null)} isLoading={mesgul} title="Eforu Sil" confirmText="Sil"
                message={silinen ? `${silinen.date.split('-').reverse().join('.')} tarihli ${saatYaz(silinen.hours)} efor silinecek.` : ''}
                onConfirm={() => silinen && yap(() => eforApi.sil(silinen.id), 'Efor silindi.', 'Efor silinemedi.')}
            />
        </>
    );
}
