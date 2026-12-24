import { useState } from 'react';
import Link from 'next/link';
import { Briefcase } from 'lucide-react';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import useListe from '@/hooks/useListe';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { terminDurumu, type Kaydim, type TerminDurumu } from '@/lib/profile-api';

/** Kişinin sorumlu olduğu bütün kayıtlar; açılışta süren işler gösterilir. */
export default function KayitlarimSekmesi({ kayitlar, termin, yenile }: { kayitlar: Kaydim[]; /** Genel Bakış kartından gelinmişse açılış süzgeci */ termin: TerminDurumu | null; yenile: () => Promise<void> }) {
    const [biten, setBiten] = useState(false);
    const secilen = kayitlar.filter(k => k.bitti === biten);
    const riskli = kayitlar.some(k => k.risk), birimli = kayitlar.some(k => k.birim), kodlu = kayitlar.some(k => k.kod), terminli = kayitlar.some(k => k.termin);
    const liste = useListe(secilen, {
        ara: { kayitNo: k => k.kod, baslik: k => k.baslik, ...(birimli && { birim: (k: Kaydim) => k.birim }) },
        suzgec: { tur: { deger: k => k.tur }, durum: { deger: k => k.durum }, riskSeviyesi: { deger: k => k.risk, secenekler: riskli ? secenekler(RISK_DUZEYLERI) : [] }, gecikme: { deger: terminDurumu, secenekler: secenekler(terminli ? ['Termini Geçen', '30 Gün İçinde Dolacak'] : []), acilis: termin ? [termin] : [] } },
        ...(terminli && { tarih: { alan: 'termin' as const, deger: (k: Kaydim) => k.termin } }), yenile,
    });
    return (
        <div className="space-y-6">
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable
                title="Kayıtlarım" icon={Briefcase} data={liste.satirlar} rowKey={k => `${k.tur}-${k.id}`} paginated itemsPerPage={20} emptyTitle={biten ? 'Tamamlanan kaydınız yok' : 'Süren kaydınız yok'} {...liste.tablo}
                rightElement={<SegmentedTabs tabs={[{ id: 'suren', label: 'Süren', count: kayitlar.filter(k => !k.bitti).length }, { id: 'biten', label: 'Tamamlanan', count: kayitlar.filter(k => k.bitti).length }]} activeTab={biten ? 'biten' : 'suren'} onChange={id => setBiten(id === 'biten')} />}
                columns={[
                    ...(kodlu ? [{ key: 'kod', header: 'Kayıt No', sortable: true, render: (k: Kaydim) => (k.kod ? <CodeBadge code={k.kod} size="sm" /> : '-') }] : []),
                    { key: 'tur', header: 'Tür', sortable: true, render: k => k.tur },
                    { key: 'baslik', header: 'Başlık', sortable: true, align: 'left', render: k => <Link href={k.yol} className="font-medium text-slate-800 hover:text-primary">{k.baslik}</Link> },
                    ...(birimli ? [{ key: 'birim', header: 'Birim', sortable: true, align: 'left' as const, render: (k: Kaydim) => k.birim || '-' }] : []),
                    ...(riskli ? [{ key: 'risk', header: 'Risk', sortable: true, type: 'risk' as const }] : []),
                    { key: 'durum', header: 'Durum', sortable: true, render: k => <StatusBadge value={k.durum} size="sm" /> },
                    ...(terminli ? [{ key: 'termin', header: 'Termin', sortable: true, render: (k: Kaydim) => <DateDisplay value={k.termin} /> }] : []),
                ]}
            />
        </div>
    );
}
