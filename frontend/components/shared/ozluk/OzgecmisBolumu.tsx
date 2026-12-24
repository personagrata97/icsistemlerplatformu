import { Briefcase, GraduationCap, Plus, TrendingUp } from 'lucide-react';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import TableActions from '@/components/ui/TableActions';
import type { OzlukKancasi } from '@/hooks/useOzluk';

/** İş deneyimi, öğrenim ve kurum içi görev değişiklikleri */
export default function OzgecmisBolumu({ kanca }: { kanca: OzlukKancasi }) {
    const { ozluk, yeni, islemler } = kanca;
    return (
        <div className="space-y-6">
            <DataTable
                title="İş Deneyimi" icon={Briefcase} data={ozluk?.deneyimler ?? []} loading={!ozluk} rowKey="id" emptyTitle="Deneyim kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('deneyimler')}>Yeni Deneyim</Button>}
                columns={[
                    { key: 'companyName', header: 'Kurum', sortable: true, align: 'left', render: d => d.companyName },
                    { key: 'position', header: 'Görev', sortable: true, align: 'left', render: d => d.position },
                    { key: 'department', header: 'Birim', sortable: true, align: 'left', render: d => d.department || '-' },
                    { key: 'startDate', header: 'Başlangıç', sortable: true, render: d => <DateDisplay value={d.startDate} /> },
                    { key: 'endDate', header: 'Bitiş', sortable: true, render: d => (d.isCurrent ? 'Sürüyor' : <DateDisplay value={d.endDate} />) },
                    { key: 'actions', render: d => <TableActions items={islemler('deneyimler', d, `${d.companyName}, ${d.position}`)} /> },
                ]}
            />
            <DataTable
                title="Öğrenim" icon={GraduationCap} data={ozluk?.ogrenimler ?? []} loading={!ozluk} rowKey="id" emptyTitle="Öğrenim kaydı yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => yeni('ogrenimler')}>Yeni Öğrenim</Button>}
                columns={[
                    { key: 'schoolName', header: 'Okul', sortable: true, align: 'left', render: o => o.schoolName },
                    { key: 'department', header: 'Bölüm', sortable: true, align: 'left', render: o => [o.faculty, o.department].filter(Boolean).join(', ') },
                    { key: 'degree', header: 'Derece', sortable: true, render: o => o.degree || '-' },
                    { key: 'graduationYear', header: 'Mezuniyet Yılı', sortable: true, render: o => o.graduationYear ?? '-' },
                    { key: 'actions', render: o => <TableActions items={islemler('ogrenimler', o, o.schoolName)} /> },
                ]}
            />
            {!!ozluk?.gorevler.length && (
                <DataTable
                    title="Görev Değişiklikleri" icon={TrendingUp} data={ozluk.gorevler} rowKey="id"
                    columns={[
                        { key: 'promotionDate', header: 'Tarih', sortable: true, render: g => <DateDisplay value={g.promotionDate} endDate={g.endDate} /> },
                        { key: 'type', header: 'Tür', sortable: true, render: g => g.type || '-' },
                        { key: 'title', header: 'Yeni Ünvan', sortable: true, align: 'left', render: g => g.title },
                        { key: 'previousTitle', header: 'Önceki Ünvan', sortable: true, align: 'left', render: g => g.previousTitle || '-' },
                        { key: 'department', header: 'Birim', sortable: true, align: 'left', render: g => g.department || '-' },
                    ]}
                />
            )}
        </div>
    );
}
