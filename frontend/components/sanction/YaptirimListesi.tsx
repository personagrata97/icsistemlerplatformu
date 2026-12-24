'use client';

import React, { useState } from 'react';
import { ListChecks } from 'lucide-react';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PageTabs from '@/components/shared/PageTabs';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { formatDate } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { KAYIT_TURU, secenekler, type ListeKaydi } from '@/lib/yaptirim';
import ListeKaydiPenceresi from './ListeKaydiPenceresi';


interface Ozellik {
    kod: string;
    /** Kaynağın kayıt için kullandığı numaranın adı */
    numaraAdi: string;
}

/** Resmî yaptırım listelerinin tek ekranı; listeler yalnızca adlarıyla ayrılır. */
export default function YaptirimListesi({ kod, numaraAdi }: Ozellik) {
    const liste = useSunucuListesi<{ items: ListeKaydi[]; total: number }>(
        ({ ara, suzgec, page, pageSize, sortBy, sortDir }) => sanctionApi.getListEntities(kod, { page, pageSize, sortBy, sortDir, search: ara || undefined, tur: suzgec.tur.length === 1 ? suzgec.tur[0] : undefined }),
        { sira: { sutun: 'adSoyad', yon: 'asc' }, suzgec: { tur: [] as string[] }, hata: 'Liste kayıtları okunamadı.' },
    );
    const { veri } = liste;
    const [secili, setSecili] = useState<ListeKaydi | null>(null);

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="yaptirimListeleri" />
            <PageToolbar
                onRefresh={liste.yenile} searchPlaceholder={`Ad, diğer ad, ${numaraAdi.toLocaleLowerCase('tr-TR')} ya da kimlik no ara...`} searchValue={liste.arama} onSearchChange={liste.setArama}
                filters={
                    <DataFilterPanel data={[]} onClear={liste.temizle} fields={[
                        { id: 'tur', label: 'Tür', accessor: () => null, value: liste.suzgec.tur, onChange: v => liste.suz('tur', v), staticOptions: secenekler(KAYIT_TURU) },
                    ]} />
                }
            />
            <DataTable<ListeKaydi>
                data={veri?.items ?? []} rowKey="id" onRowClick={setSecili}
                columns={[
                    { key: 'kararNo', header: numaraAdi, width: '170px', align: 'left', type: 'code' },
                    { key: 'adSoyad', header: 'Ad', width: '300px', align: 'left', sortable: true, render: k => <span className="block min-w-[220px] text-sm font-semibold text-slate-900">{k.adSoyad}</span> },
                    { key: 'tur', header: 'Tür', width: '130px', sortable: true, render: k => <span className="whitespace-nowrap text-sm text-slate-600">{KAYIT_TURU[k.tur] ?? k.tur}</span> },
                    { key: 'aciklama', header: 'Açıklama', grow: true, align: 'left', render: k => <span className="text-sm text-slate-600 line-clamp-2">{k.aciklama || '-'}</span> },
                    { key: 'listeyeGirisTarihi', header: 'Listeye Giriş', width: '140px', sortable: true, render: k => <span className="text-sm tabular-nums text-slate-600">{formatDate(k.listeyeGirisTarihi)}</span> },
                    { key: 'actions', header: 'İşlemler', width: '90px', render: k => <TableActions items={[{ islem: 'incele', onClick: () => setSecili(k) }]} /> },
                ]}
                emptyIcon={ListChecks} emptyTitle={liste.suzulu ? 'Kayıt bulunamadı' : 'Bu liste yüklenmedi'} emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan kayıt yok.' : 'Liste boşken taramalar bu listeyi kapsamaz.'}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="kayıt"
            />
            {secili && <ListeKaydiPenceresi kayit={secili} numaraAdi={numaraAdi} onClose={() => setSecili(null)} />}
        </div>
    );
}
