'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, FileCheck } from 'lucide-react';
import AksiyonPenceresi, { type AksiyonKaydi, type AksiyonKurallari } from '@/components/shared/aksiyon/AksiyonPenceresi';
import AksiyonTermini from '@/components/shared/aksiyon/AksiyonTermini';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { AKSIYON_DURUMU, type Aksiyon, type AksiyonListesi, type AksiyonSuzgeci } from '@/lib/aksiyon';

const SUZGECLER = [
    ...Object.entries(AKSIYON_DURUMU).map(([value, label]) => ({ value, label })),
    { value: 'GECIKMIS', label: 'Termini geçenler' },
    { value: 'YAKLASAN', label: 'Termini 15 gün içinde olanlar' },
];

interface AksiyonTakibiProps<T extends Aksiyon> {
    oku: (suzgec: AksiyonSuzgeci) => Promise<AksiyonListesi<T>>;
    kurallar: AksiyonKurallari;
    kayit: (a: T) => AksiyonKaydi;
    kayitSutunu: { header: string; width: string; align?: 'left' | 'center'; render: (a: T) => React.ReactNode };
    aramaMetni: string;
    bosMetin: string;
}

/** Birimlerin aksiyonları: sayılar, süzgeçler, liste ve aksiyon penceresi. Her modülün Aksiyon Takibi ekranı bunu kullanır. */
export default function AksiyonTakibi<T extends Aksiyon>({ oku, kurallar, kayit, kayitSutunu, aramaMetni, bosMetin }: AksiyonTakibiProps<T>) {
    const baslangic = useSearchParams().get('status');
    const [seciliId, setSeciliId] = useState<string | null>(null);
    const liste = useSunucuListesi(
        ({ suzgec, ...i }) => oku({ ...i, durum: suzgec.durum.join(',') }),
        { sira: { sutun: 'terminTarihi', yon: 'asc' }, suzgec: { durum: baslangic?.split(',').filter(Boolean) ?? [] }, hata: 'Aksiyonlar okunamadı.' },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const secili = veri?.items.find(a => a.id === seciliId);

    return (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Takipteki Aksiyonlar" value={ozet?.acik ?? '-'} icon={Clock} color="blue" infoTooltip="Henüz tamamlanmamış aksiyonlar" {...liste.kart('durum', ['ACIK', 'KANIT_BEKLENIYOR'])} />
                <StatCard title="Belgesi İncelenecekler" value={ozet?.incelemede ?? '-'} icon={FileCheck} color="amber" infoTooltip="Belgesi eklenmiş, karar bekleyen aksiyonlar" {...liste.kart('durum', ['KANIT_BEKLENIYOR'])} />
                <StatCard title="Termini Geçenler" value={ozet?.geciken ?? '-'} icon={AlertTriangle} color="red" infoTooltip="Termin günü geçtiği halde tamamlanmamış aksiyonlar" {...liste.kart('durum', ['GECIKMIS'])} />
                <StatCard title="Tamamlananlar" value={ozet?.tamamlanan ?? '-'} icon={CheckCircle2} color="emerald" infoTooltip="Belgesi kabul edilmiş ya da yerinde doğrulanmış aksiyonlar" {...liste.kart('durum', ['TAMAMLANDI'])} />
            </div>

            <PageToolbar
                searchPlaceholder={aramaMetni}
                searchValue={liste.arama}
                onSearchChange={liste.setArama}
                filters={<DataFilterPanel data={[]} onClear={liste.temizle} fields={[{ id: 'durum', label: 'Durum', accessor: () => null, value: liste.suzgec.durum, onChange: v => liste.suz('durum', v), staticOptions: SUZGECLER }]} />}
                rightActions={<RefreshButton onClick={liste.yenile} />}
            />

            <DataTable<T>
                data={veri?.items ?? []}
                rowKey="id"
                onRowClick={a => setSeciliId(a.id)}
                columns={[
                    { key: 'kayit', sortable: false, ...kayitSutunu },
                    {
                        key: 'aksiyonTanimi', header: 'Aksiyon', grow: true, align: 'left', sortable: true, render: a => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{a.aksiyonTanimi}</div>
                                <div className="text-xs text-slate-500 mt-0.5">{[kayit(a).birim, a.sorumlu !== kayit(a).birim && a.sorumlu].filter(Boolean).join(' · ')}</div>
                            </div>
                        ),
                    },
                    { key: 'terminTarihi', header: 'Termin', width: '140px', sortable: true, render: a => <AksiyonTermini aksiyon={a} /> },
                    { key: 'durum', header: 'Durum', width: '160px', sortable: true, render: a => <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                    { key: 'actions', header: 'İşlemler', width: '100px', align: 'center', render: a => <TableActions items={[{ islem: 'incele', onClick: () => setSeciliId(a.id) }]} /> },
                ]}
                emptyIcon={CheckCircle2}
                emptyTitle="Aksiyon bulunamadı"
                emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan aksiyon yok.' : bosMetin}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="aksiyon"
            />

            {secili && <AksiyonPenceresi key={secili.id} aksiyon={secili} kayit={kayit(secili)} kurallar={kurallar} onClose={() => setSeciliId(null)} onDegisti={liste.yenile} />}
        </>
    );
}
