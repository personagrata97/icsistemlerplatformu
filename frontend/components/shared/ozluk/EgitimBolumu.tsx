'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Award, CheckCircle2, Clock, GraduationCap, Plus } from 'lucide-react';
import EgitimAyrintisi from '@/components/shared/ozluk/EgitimAyrintisi';
import { ucretYaz } from '@/components/shared/ozluk/UcretAlani';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import type { OzlukKancasi } from '@/hooks/useOzluk';
import { belgeIndir } from '@/lib/belgeler';
import { KATILIM_BEKLIYOR } from '@/lib/egitim-api';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Yıllık eğitim saati hedefi olan modüllerde hedef de gösterilir. */
export default function EgitimBolumu({ kanca, hedefli }: { kanca: OzlukKancasi; hedefli?: boolean }) {
    const { ozluk, kisi, yeni, yukle, islemler } = kanca;
    const { showToast } = useToast();
    const [secili, setSecili] = useState<string | null>(null);
    const o = ozluk?.egitimOzeti, kendisi = kisi === 'ben';
    // Bildirimden gelince eğitim kendiliğinden açılır.
    const istenen = useSearchParams().get('egitim'), acilan = useRef<string | null>(null);
    useEffect(() => {
        if (!istenen || !ozluk || acilan.current === istenen) return;
        acilan.current = istenen;
        if (ozluk.egitimler.some(e => e.id === istenen)) setSecili(istenen);
    }, [istenen, ozluk]);
    const indir = (id: string) => belgeIndir.ozluk(kisi, id).catch(e => showToast(getUserErrorMessage(e, 'Belge indirilemedi.'), 'error'));
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <StatCard olcu title={`${o?.yil ?? ''} Yılı Eğitim Saati`} value={o ? (hedefli ? `${o.tamamlanan} / ${o.hedef}` : o.tamamlanan) : '-'} tone="success" icon={CheckCircle2} infoTooltip="Yöneticinin onayladığı katılımların toplamı. Eğitim, bittiği yıla sayılır." />
                <StatCard olcu title="Planlanan Eğitim Saati" value={o?.planlanan} tone="neutral" icon={Clock} />
            </div>
            <DataTable
                title="Eğitimler" onRowClick={e => setSecili(e.id)} icon={GraduationCap} data={ozluk?.egitimler ?? []} loading={!ozluk} rowKey="id" paginated itemsPerPage={10} emptyTitle="Eğitim kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('egitimler')}>Yeni Eğitim</Button>}
                columns={[
                    { key: 'name', header: 'Eğitim', sortable: true, align: 'left', render: e => e.name },
                    { key: 'provider', header: 'Eğitimi Veren Kurum', sortable: true, align: 'left', render: e => e.provider || '-' },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: e => <DateDisplay value={e.startDate} endDate={e.endDate} /> },
                    { key: 'hours', header: 'Süre (Saat)', sortable: true, render: e => e.hours ?? '-' },
                    { key: 'ucret', header: 'Ücret', sortable: true, align: 'right', sortValue: e => e.ucret ?? e.tahminiUcret ?? 0, render: e => (e.kurumAtadi ? '-' : ucretYaz(e)) },
                    { key: 'status', header: 'Durum', sortable: true, render: e => <StatusBadge value={e.status} size="sm" /> },
                    { key: 'actions', render: e => <TableActions items={[{ islem: kendisi && !e.kurumAtadi && e.status === KATILIM_BEKLIYOR ? 'katilimBildir' : 'incele', onClick: () => setSecili(e.id) }, ...(e.degistirilebilir ? islemler('egitimler', e, e.name) : [])]} /> },
                ]}
            />
            <DataTable
                title="Sertifikalar" icon={Award} data={ozluk?.sertifikalar ?? []} loading={!ozluk} rowKey="id" paginated itemsPerPage={10} emptyTitle="Sertifika kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('sertifikalar')}>Yeni Sertifika</Button>}
                columns={[
                    { key: 'name', header: 'Sertifika', sortable: true, align: 'left', render: s => s.name },
                    { key: 'provider', header: 'Veren Kurum', sortable: true, align: 'left', render: s => s.provider || '-' },
                    { key: 'belge', header: 'Belge', render: s => (s.belge ? 'Var' : '-') },
                    // Eski kayıtlarda yalnızca yıl yazılmış olabilir.
                    { key: 'date', header: 'Alındığı Tarih', sortable: true, render: s => (s.date && !/^\d{4}-\d{2}-\d{2}/.test(s.date) ? s.date : <DateDisplay value={s.date} />) },
                    { key: 'actions', render: s => <TableActions items={[{ islem: 'indir', hidden: !s.belge, onClick: () => { void indir(s.belge!.id); } }, ...islemler('sertifikalar', s, s.name)]} /> },
                ]}
            />
            {secili && <EgitimAyrintisi kisi={kisi} id={secili} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </div>
    );
}
