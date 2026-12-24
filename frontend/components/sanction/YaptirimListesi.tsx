'use client';

import React from 'react';
import { ListChecks } from 'lucide-react';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { formatDate } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';

interface ListeKaydi { id: string; adSoyad: string; tur: string; kararNo: string | null; aciklama: string | null; listeyeGirisTarihi: string | null }

const TURLER = [{ value: 'GERCEK', label: 'Gerçek Kişi' }, { value: 'TUZEL', label: 'Tüzel Kişi' }];

interface Ozellik {
    kod: string;
    baslik: string;
    altBaslik: string;
    /** Kaynağın kayıt için kullandığı numaranın adı */
    numaraAdi: string;
}

/** Resmî yaptırım listelerinin tek ekranı; listeler yalnızca adlarıyla ayrılır. */
export default function YaptirimListesi({ kod, baslik, altBaslik, numaraAdi }: Ozellik) {
    const liste = useSunucuListesi<{ items: ListeKaydi[]; total: number }>(
        ({ ara, suzgec, page, pageSize, sortBy, sortDir }) => sanctionApi.getListEntities(kod, ara, { page, pageSize, sortBy, sortDir, tur: suzgec.tur.length === 1 ? suzgec.tur[0] : undefined }),
        { sira: { sutun: 'adSoyad', yon: 'asc' }, suzgec: { tur: [] as string[] }, hata: 'Liste kayıtları okunamadı.' },
    );
    const { veri } = liste;

    return (
        <div className="space-y-6">
            <PageHeader title={baslik} subtitle={altBaslik} />
            <PageToolbar
                onRefresh={liste.yenile} searchPlaceholder={`Ad, ${numaraAdi.toLocaleLowerCase('tr-TR')} ya da açıklama ara...`} searchValue={liste.arama} onSearchChange={liste.setArama}
                filters={
                    <DataFilterPanel data={[]} onClear={liste.temizle} fields={[
                        { id: 'tur', label: 'Tür', accessor: () => null, value: liste.suzgec.tur, onChange: v => liste.suz('tur', v), staticOptions: TURLER },
                    ]} />
                }
            />
            <DataTable<ListeKaydi>
                data={veri?.items ?? []} rowKey="id"
                columns={[
                    { key: 'kararNo', header: numaraAdi, width: '170px', align: 'left', type: 'code' },
                    { key: 'adSoyad', header: 'Ad', width: '300px', align: 'left', sortable: true, render: k => <span className="block min-w-[220px] text-sm font-semibold text-slate-900">{k.adSoyad}</span> },
                    { key: 'tur', header: 'Tür', width: '130px', sortable: true, render: k => <span className="whitespace-nowrap text-sm text-slate-600">{k.tur === 'TUZEL' ? 'Tüzel kişi' : 'Gerçek kişi'}</span> },
                    { key: 'aciklama', header: 'Açıklama', grow: true, align: 'left', render: k => <span className="text-sm text-slate-600 line-clamp-2">{k.aciklama || '-'}</span> },
                    { key: 'listeyeGirisTarihi', header: 'Listeye Giriş', width: '140px', sortable: true, render: k => <span className="text-sm tabular-nums text-slate-600">{formatDate(k.listeyeGirisTarihi)}</span> },
                ]}
                emptyIcon={ListChecks} emptyTitle={liste.suzulu ? 'Kayıt bulunamadı' : 'Bu liste yüklenmedi'} emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan kayıt yok.' : 'Liste boşken taramalar bu listeyi kapsamaz.'}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="kayıt"
            />
        </div>
    );
}
