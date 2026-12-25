'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { TALEP_ADI, TALEP_DURUMU, talepApi, type YetkiTalebi } from '@/lib/erisim-api';
import { formatDateTime } from '@/lib/format-utils';

export default function YetkiTalepleriSayfasi() {
    const router = useRouter();
    const liste = useSunucuListesi(
        ({ suzgec, tarih: _, ...i }) => talepApi.liste({ ...i, durum: suzgec.durum.join(','), tur: suzgec.talepTuru.join(',') }),
        {
            ara: ['kullanici', 'rol', 'isteyen', 'gerekce'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Yetki talepleri okunamadı.',
            suzgec: { durum: { secenekler: secenekler(TALEP_DURUMU) }, talepTuru: { secenekler: secenekler(TALEP_ADI) } },
        },
    );
    const ac = (t: YetkiTalebi) => router.push(`/settings/access-requests/${t.id}`);
    return (
        <div>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<YetkiTalebi>
                data={liste.veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'hedefAd', header: 'Kullanıcı ya da Rol', grow: true, align: 'left', sortable: false, baslik: true, render: t => <div className="min-w-[220px]"><p className="cell-title">{t.hedefAd}</p><p className="cell-subtitle">{t.ozet}</p></div> },
                    { key: 'tur', header: 'Talep Türü', width: '190px', align: 'left', sortable: false, render: t => <span className="text-sm text-slate-700">{TALEP_ADI[t.tur]}</span> },
                    { key: 'isteyen', header: 'İsteyen', width: '160px', align: 'left', sortable: false },
                    { key: 'created_at', header: 'Talep Tarihi', width: '150px', sortable: true, render: t => <span className="whitespace-nowrap text-sm tabular-nums text-slate-700">{formatDateTime(t.created_at)}</span> },
                    { key: 'durum', header: 'Durum', width: '190px', sortable: false, render: t => <div className="flex flex-col items-center gap-1"><StatusBadge value={t.durum} />{t.onaylanir && <span className="text-xs text-slate-500">Sizin onayınız bekleniyor</span>}</div> },
                    { key: 'actions', render: t => <TableActions items={[{ islem: 'incele', onClick: () => ac(t) }]} /> },
                ]}
                emptyIcon={ShieldCheck} emptyTitle="Yetki talebi yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="talep"
            />
        </div>
    );
}
