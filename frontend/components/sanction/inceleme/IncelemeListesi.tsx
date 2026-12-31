'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Search, ShieldAlert, UserCheck } from 'lucide-react';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { INCELEME_ADI, incelemeApi, NEDEN, RISK_SEVIYESI, SONUC, type IncelemeSatiri } from '@/lib/inceleme-api';
import YeniIncelemePenceresi from './YeniIncelemePenceresi';

export default function IncelemeListesi() {
    const router = useRouter();
    const adres = useSearchParams();
    const [sorumlular, setSorumlular] = useState<{ id: string; displayName: string }[]>([]);
    const [yeni, setYeni] = useState(false);
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await incelemeApi.liste({ ...i, durum: suzgec.durum.join(','), neden: suzgec.neden.join(','), sonuc: suzgec.sonuc.join(','), sorumlu: suzgec.sorumlu.join(',') });
            setSorumlular(veri.sorumlular);
            return veri;
        },
        {
            ara: ['incelemeNo', 'musteri'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Müşteri incelemeleri okunamadı.',
            suzgec: {
                durum: { secenekler: secenekler(INCELEME_ADI), acilis: adres.get('durum')?.split(',') }, neden: { secenekler: secenekler(NEDEN) }, sonuc: { secenekler: secenekler(SONUC) },
                sorumlu: { secenekler: [{ value: 'YOK', label: 'Atanmadı' }, ...sorumlular.map(k => ({ value: k.id, label: k.displayName }))], acilis: adres.get('sorumlu')?.split(',') },
            },
        },
    );
    const ozet = liste.veri?.ozet;
    const ac = (i: IncelemeSatiri) => router.push(`/sanction/reviews/${i.id}`);
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="İncelenen" value={ozet?.incelemede ?? '-'} icon={Search} {...liste.kart('durum', ['INCELEMEDE'])} />
                <StatCard title="Onay Bekleyen" value={ozet?.onayda ?? '-'} icon={UserCheck} tone="warning" {...liste.kart('durum', ['ONAYDA'])} />
                <StatCard title="Tedbirle Süren" value={ozet?.tedbirli ?? '-'} icon={ShieldAlert} tone="warning" infoTooltip="Sıkılaştırılmış tedbirle sürmesine karar verilen incelemeler" {...liste.kart('sonuc', ['TEDBIRLI'])} />
                <StatCard title="Sonuçlanan" value={ozet?.sonuclanan ?? '-'} icon={CheckCircle2} tone="success" {...liste.kart('durum', ['SONUCLANDI'])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni İnceleme" addYetki="SANCTION:MATCH_DECIDE" onAddClick={() => setYeni(true)} />
            <DataTable<IncelemeSatiri>
                data={liste.veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'no', header: 'İnceleme No', width: '150px', sortable: true, render: i => <CodeBadge code={i.no} /> },
                    { key: 'musteri', header: 'Müşteri', grow: true, align: 'left', render: i => <div className="min-w-[180px]"><div className="text-sm font-semibold text-slate-900">{i.musteri}</div><div className="mt-0.5 text-xs text-slate-500">{NEDEN[i.neden]}</div></div> },
                    { key: 'risk', header: 'Risk Seviyesi', width: '130px', render: i => <StatusBadge type="risk" value={i.risk && RISK_SEVIYESI[i.risk.seviye]} /> },
                    { key: 'sorumlu', header: 'Sorumlu', width: '160px', align: 'left', render: i => <span className="whitespace-nowrap text-sm text-slate-700">{i.sorumlu?.displayName ?? 'Atanmadı'}</span> },
                    { key: 'durum', header: 'Durum', width: '220px', sortable: true, render: i => <div className="flex flex-col items-center gap-1"><StatusBadge value={INCELEME_ADI[i.durum]} />{i.sonuc && <span className="text-xs text-slate-500">{SONUC[i.sonuc]}</span>}</div> },
                    { key: 'sonrakiTarih', header: 'Yeniden İnceleme', width: '140px', sortable: false, type: 'date' },
                    { key: 'actions', render: i => <TableActions items={[{ islem: 'incele', onClick: () => ac(i) }]} /> },
                ]}
                emptyIcon={CheckCircle2} emptyTitle="İnceleme yok" emptyDescription="Yüksek riskli müşterilere inceleme kendiliğinden açılır." {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="inceleme"
            />
            {yeni && <YeniIncelemePenceresi onClose={() => setYeni(false)} onAcildi={id => router.push(`/sanction/reviews/${id}`)} />}
        </div>
    );
}
