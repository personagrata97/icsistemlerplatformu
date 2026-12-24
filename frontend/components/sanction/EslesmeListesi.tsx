'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { ESLESME_DURUMU, ESLESME_TURU, secenekler, type Eslesme } from '@/lib/yaptirim';
import EslesmeKarariPenceresi from './EslesmeKarariPenceresi';

/** Müşterilerin yaptırım listeleriyle eşleşmeleri; ana panel ve tarama sonuçları aynı tabloyu kullanır. */
export default function EslesmeListesi({ durum, onDegisti }: { durum?: string[]; onDegisti?: () => void }) {
    const { showToast } = useToast();
    const [secili, setSecili] = useState<Eslesme | null>(null);
    const [listeler, setListeler] = useState<{ value: string; label: string }[]>([]);
    const liste = useSunucuListesi<{ items: Eslesme[]; total: number }>(
        ({ page, pageSize, ara, sortBy, sortDir, suzgec }) => sanctionApi.getMatches({ page, pageSize, sortBy, sortDir, ara: ara || undefined, durum: suzgec.durum.join(',') || undefined, liste: suzgec.liste.join(',') || undefined }),
        { sira: { sutun: 'skor', yon: 'desc' }, suzgec: { durum: durum ?? ['ACIK', 'INCELEMEDE'], liste: [] as string[] }, hata: 'Eşleşmeler okunamadı.' },
    );
    useEffect(() => { sanctionApi.getLists().then(l => setListeler(l.map(x => ({ value: x.kod, label: x.ad })))).catch(() => undefined); }, []);
    const secim = durum?.join(',');
    const { suz } = liste;
    // Üstteki sayı kartına tıklanınca liste o duruma süzülür.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (secim !== undefined) suz('durum', secim ? secim.split(',') : []); }, [secim]);

    const uyumKaydi = async (e: Eslesme) => {
        try {
            await sanctionApi.createFindingFromMatch(e.id);
            showToast('İç Kontrol modülünde eksiklik kaydı açıldı.', 'success');
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Eksiklik kaydı açılamadı.'), 'error');
        }
    };

    return (
        <div className="space-y-4">
            <PageToolbar
                searchPlaceholder="Müşteri ya da listedeki ad ara..." searchValue={liste.arama} onSearchChange={liste.setArama} onRefresh={liste.yenile}
                filters={
                    <DataFilterPanel data={[]} onClear={liste.temizle} fields={[
                        { id: 'durum', label: 'Durum', accessor: () => null, value: liste.suzgec.durum, onChange: v => liste.suz('durum', v), staticOptions: secenekler(ESLESME_DURUMU) },
                        { id: 'liste', label: 'Liste', accessor: () => null, value: liste.suzgec.liste, onChange: v => liste.suz('liste', v), staticOptions: listeler },
                    ]} />
                }
            />
            <DataTable<Eslesme>
                data={liste.veri?.items ?? []} rowKey="id" onRowClick={setSecili}
                columns={[
                    { key: 'musteri', header: 'Müşteri', sortable: false, width: '230px', align: 'left', render: e => <span className="block min-w-[170px] text-sm font-semibold text-slate-900">{e.musteri.ad}</span> },
                    { key: 'kayit', header: 'Listedeki Ad', sortable: false, grow: true, align: 'left', render: e => <div className="text-sm text-slate-700">{e.eslesenAd ?? e.kayit.ad}<span className="block text-xs text-slate-500">{e.kayit.liste}</span></div> },
                    { key: 'eslesmeTuru', header: 'Eşleşen Bilgi', sortable: true, width: '160px', render: e => <span className="whitespace-nowrap text-sm text-slate-600">{ESLESME_TURU[e.eslesmeTuru] ?? e.eslesmeTuru}</span> },
                    { key: 'skor', header: 'Benzerlik', sortable: true, width: '110px', align: 'right', render: e => <span className="text-sm tabular-nums text-slate-700">{e.skor}</span> },
                    { key: 'durum', header: 'Durum', sortable: true, width: '170px', render: e => <StatusBadge value={ESLESME_DURUMU[e.durum]} /> },
                    { key: 'created_at', header: 'Tarih', sortable: true, width: '110px', render: e => <DateDisplay date={e.created_at} className="text-sm text-slate-600" /> },
                    {
                        key: 'actions', header: 'İşlemler', width: '90px', render: e => (
                            <TableActions items={[
                                { islem: 'incele', onClick: () => setSecili(e) },
                                { islem: 'uyumKaydi', hidden: e.durum !== 'DOGRULANDI', yetki: 'SANCTION:MATCH_DECIDE', onClick: () => uyumKaydi(e) },
                            ]} />
                        ),
                    },
                ]}
                emptyIcon={ShieldCheck} emptyTitle="Eşleşme yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="eşleşme"
            />
            {secili && <EslesmeKarariPenceresi eslesme={secili} onClose={() => setSecili(null)} onKaydedildi={() => { setSecili(null); liste.yenile(); onDegisti?.(); }} />}
        </div>
    );
}
