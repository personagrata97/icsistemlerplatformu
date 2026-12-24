import { Award, CheckCircle2, Clock, GraduationCap, Plus } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import type { OzlukKancasi } from '@/hooks/useOzluk';

/** Yıllık eğitim saati hedefi olan modüllerde hedef de gösterilir. */
export default function EgitimBolumu({ kanca, hedefli }: { kanca: OzlukKancasi; hedefli?: boolean }) {
    const { ozluk, yeni, islemler } = kanca;
    const o = ozluk?.egitimOzeti;
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatCard title={`${o?.yil ?? ''} Yılı Eğitim Saati`} value={o ? (hedefli ? `${o.tamamlanan} / ${o.hedef}` : o.tamamlanan) : '-'} tone="success" icon={CheckCircle2} infoTooltip="Bu yıl tamamlanan eğitimlerin toplamı; eğitim, bittiği yıla sayılır." />
                <StatCard title="Planlanan Eğitim Saati" value={o?.planlanan} tone="neutral" icon={Clock} />
                <StatCard title="Sertifika" value={ozluk?.sertifikalar.length} icon={Award} />
            </div>
            <DataTable
                title="Eğitimler" icon={GraduationCap} data={ozluk?.egitimler ?? []} loading={!ozluk} rowKey="id" paginated itemsPerPage={10} emptyTitle="Eğitim kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('egitimler')}>Yeni Eğitim</Button>}
                columns={[
                    { key: 'name', header: 'Eğitim', sortable: true, align: 'left', render: e => e.name },
                    { key: 'provider', header: 'Eğitimi Veren Kurum', sortable: true, align: 'left', render: e => e.provider || '-' },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: e => <DateDisplay value={e.startDate} endDate={e.endDate} /> },
                    { key: 'hours', header: 'Süre (Saat)', sortable: true, render: e => e.hours ?? '-' },
                    { key: 'status', header: 'Durum', sortable: true, render: e => <StatusBadge value={e.status} size="sm" /> },
                    { key: 'actions', render: e => (e.kurumAtadi ? <Badge variant="gray" size="sm">Toplu atama</Badge> : <TableActions items={islemler('egitimler', e, e.name)} />) },
                ]}
            />
            <DataTable
                title="Sertifikalar" icon={Award} data={ozluk?.sertifikalar ?? []} loading={!ozluk} rowKey="id" paginated itemsPerPage={10} emptyTitle="Sertifika kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('sertifikalar')}>Yeni Sertifika</Button>}
                columns={[
                    { key: 'name', header: 'Sertifika', sortable: true, align: 'left', render: s => s.name },
                    { key: 'provider', header: 'Veren Kurum', sortable: true, align: 'left', render: s => s.provider || '-' },
                    // Eski kayıtlarda yalnızca yıl yazılmış olabilir.
                    { key: 'date', header: 'Alındığı Tarih', sortable: true, render: s => (s.date && !/^\d{4}-\d{2}-\d{2}/.test(s.date) ? s.date : <DateDisplay value={s.date} />) },
                    { key: 'actions', render: s => <TableActions items={islemler('sertifikalar', s, s.name)} /> },
                ]}
            />
        </div>
    );
}
