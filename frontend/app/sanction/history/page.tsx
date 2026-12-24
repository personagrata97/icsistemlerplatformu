'use client';

import React from 'react';
import { Clock } from 'lucide-react';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { sanctionApi } from '@/lib/sanction-api';
import { secenekler, TARAMA_NEDENI, type TaramaKaydi } from '@/lib/yaptirim';

const sure = (t: TaramaKaydi) => {
    if (!t.bitis) return 'Tamamlanmadı';
    const sn = (new Date(t.bitis).getTime() - new Date(t.baslangic).getTime()) / 1000;
    return sn < 1 ? '1 saniyeden az' : sn < 60 ? `${Math.round(sn)} saniye` : `${Math.round(sn / 60)} dakika`;
};
const sayi = (n: number) => <span className="text-sm tabular-nums text-slate-700">{n.toLocaleString('tr-TR')}</span>;

export default function TaramaGecmisi() {
    const liste = useSunucuListesi<{ items: TaramaKaydi[]; total: number }>(
        ({ page, pageSize, ara, sortBy, sortDir, suzgec }) => sanctionApi.getHistory({ page, pageSize, sortBy, sortDir, ara: ara || undefined, neden: suzgec.neden.join(',') || undefined }),
        { sira: { sutun: 'baslangic', yon: 'desc' }, suzgec: { neden: [] as string[] }, hata: 'Tarama geçmişi okunamadı.' },
    );
    return (
        <div className="space-y-6">
            <PageToolbar
                searchPlaceholder="Taramayı başlatanı ara..." searchValue={liste.arama} onSearchChange={liste.setArama} onRefresh={liste.yenile}
                filters={<DataFilterPanel data={[]} onClear={liste.temizle} fields={[{ id: 'neden', label: 'Tarama', accessor: () => null, value: liste.suzgec.neden, onChange: v => liste.suz('neden', v), staticOptions: secenekler(TARAMA_NEDENI) }]} />}
            />
            <DataTable<TaramaKaydi>
                data={liste.veri?.items ?? []} rowKey="id"
                columns={[
                    { key: 'baslangic', header: 'Tarih', sortable: true, width: '160px', align: 'left', render: t => <DateDisplay date={t.baslangic} format="datetime" className="whitespace-nowrap text-sm text-slate-700" /> },
                    { key: 'tetikleyici', header: 'Tarama', sortable: true, grow: true, align: 'left', render: t => <span className="text-sm font-semibold text-slate-900">{TARAMA_NEDENI[t.tetikleyici] ?? 'Tarama'}</span> },
                    { key: 'calistiran', header: 'Başlatan', sortable: false, width: '200px', align: 'left', render: t => <span className="whitespace-nowrap text-sm text-slate-600">{t.calistiran}</span> },
                    { key: 'tarananKayitSayisi', header: 'Taranan', sortable: true, width: '120px', align: 'right', render: t => sayi(t.tarananKayitSayisi) },
                    { key: 'eslesmeSayisi', header: 'Yeni Eşleşme', sortable: true, width: '140px', align: 'right', render: t => sayi(t.eslesmeSayisi) },
                    { key: 'bitis', header: 'Süre', sortable: false, width: '140px', render: t => <span className="whitespace-nowrap text-sm text-slate-600">{sure(t)}</span> },
                ]}
                emptyIcon={Clock} emptyTitle="Tarama yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="tarama"
            />
        </div>
    );
}
