'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Calculator, CheckCircle, Layers, Target } from 'lucide-react';
import OrneklemHesaplayici from '@/components/sampling/OrneklemHesaplayici';
import YeniOrneklemPenceresi from '@/components/sampling/YeniOrneklemPenceresi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable, { Column } from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { orneklemApi, type Orneklem } from '@/lib/orneklem-api';
import { adet, kanaatAdi, KANAATLER, YONTEM_SECENEKLERI, yontemAdi } from '@/lib/sampling';

const INCELENIYOR = 'İnceleniyor', SONUCLANAN = ['Tamamlandı', 'Bulguya Dönüştürüldü'];
const DURUMLAR = [INCELENIYOR, ...SONUCLANAN].map(d => ({ value: d, label: d }));

export default function OrneklemePage() {
    const router = useRouter();
    const { showToast } = useToast();
    const [pencere, setPencere] = useState<'yeni' | 'hesap' | null>(null);

    const liste = useSunucuListesi(
        ({ suzgec, ara, tarih: _t, ...i }) => orneklemApi.liste({ ...i, search: ara, method: suzgec.yontem.join(','), status: suzgec.durum.join(','), conclusions: suzgec.kanaat.join(',') }),
        {
            ara: ['denetimNo', 'denetim', 'orneklem'], sira: { sutun: 'created_at', yon: 'desc' }, sayfaBoyu: 10, hata: 'Örneklemler okunamadı.',
            suzgec: { yontem: { secenekler: YONTEM_SECENEKLERI }, durum: { secenekler: DURUMLAR }, kanaat: { secenekler: KANAATLER } },
        },
    );
    const { durum, kanaat } = liste.suzgec, sayilar = liste.veri?.sayilar;
    const sec = (d: string[], k: string[]) => { liste.suz('durum', d); liste.suz('kanaat', k); };
    const ac = (o: { id: string }) => router.push(`/audit/sampling/${o.id}`);

    const disaAktar = async () => {
        try {
            const { ara, suzgec } = liste.sorgu;
            await belgeIndir.orneklemListesi({ search: ara, method: suzgec.yontem.join(','), status: suzgec.durum.join(','), conclusions: suzgec.kanaat.join(',') });
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste dışa aktarılamadı.'), 'error');
        }
    };

    const kolonlar: Column<Orneklem>[] = [
        { key: 'title', header: 'Örneklem', sortable: true, grow: true, baslik: true, render: o => <div><div className="cell-title">{o.title}</div><div className="text-xs text-slate-500">{[o.audit.auditCode, o.audit.title].filter(Boolean).join(' · ')}</div></div> },
        { key: 'method', header: 'Yöntem', sortable: true, render: o => yontemAdi(o.method) },
        { key: 'sampleSize', header: 'Seçilen', sortable: true, render: o => <span className="whitespace-nowrap tabular-nums">{adet(o.sampleSize)} / {adet(o.populationSize)}</span> },
        { key: 'incelenen', header: 'İncelenen', render: o => <span className="tabular-nums">{adet(o.incelenen)}</span> },
        { key: 'deviationsFound', header: 'Aykırı', sortable: true, render: o => <span className={`tabular-nums ${o.deviationsFound ? 'font-semibold text-red-600' : ''}`}>{adet(o.deviationsFound)}</span> },
        { key: 'status', header: 'Durum', sortable: true, type: 'status' },
        { key: 'conclusions', header: 'Kanaat', render: o => (o.conclusions ? <StatusBadge value={kanaatAdi(o.conclusions)} size="sm" /> : '-') },
        { key: 'actions', render: o => <TableActions items={[{ islem: 'incele', onClick: () => ac(o) }]} /> },
    ];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard title="Toplam Örneklem" value={sayilar?.toplam ?? 0} icon={<Layers size={20} />} active={!durum.length && !kanaat.length} onClick={() => sec([], [])} />
                <StatCard title="İncelemesi Süren" value={sayilar?.incelenen ?? 0} tone="info" icon={<Target size={20} />} active={durum.length === 1 && durum[0] === INCELENIYOR} onClick={() => sec([INCELENIYOR], [])} />
                <StatCard title="Sonuçlanan" value={sayilar?.sonuclanan ?? 0} tone="success" icon={<CheckCircle size={20} />} active={durum.length === 2 && !durum.includes(INCELENIYOR)} onClick={() => sec(SONUCLANAN, [])} />
                <StatCard title="Güvenilemez" value={sayilar?.guvenilemez ?? 0} tone="danger" icon={<AlertTriangle size={20} />} active={kanaat.length === 1 && kanaat[0] === 'Red'} onClick={() => sec([], ['Red'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk} showExportButton onExportClick={disaAktar}
                showAddButton addYetki="AUDIT:EDIT" addButtonText="Yeni Örneklem" onAddClick={() => setPencere('yeni')}
                rightActions={<Button variant="secondary" onClick={() => setPencere('hesap')} leftIcon={<Calculator size={16} />}>Hesaplayıcı</Button>}
            />

            <DataTable columns={kolonlar} data={liste.veri?.items ?? []} rowKey="id" onRowClick={ac} emptyTitle="Örneklem yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="örneklem" />

            {pencere === 'yeni' && <YeniOrneklemPenceresi onClose={() => setPencere(null)} onCreated={o => { showToast(`${adet(o.sampleSize)} kayıt seçildi.`, 'success'); ac(o); }} />}
            {pencere === 'hesap' && <OrneklemHesaplayici onClose={() => setPencere(null)} />}
        </div>
    );
}
