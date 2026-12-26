'use client';

import { AlertTriangle, CheckCircle, Clock, Mail } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { epostaApi, GONDERIM_DURUMU, type GidenEposta } from '@/lib/eposta-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime } from '@/lib/format-utils';
import { ayarModulu } from '@/lib/navigation';

const MODUL = Object.fromEntries((['audit', 'control', 'risk', 'ethics', 'settings'] as const).map(m => [m, ayarModulu(m)]));

export default function GidenEpostalar() {
    const { showToast } = useToast();
    const liste = useSunucuListesi(
        ({ page, pageSize, ara, suzgec }) => epostaApi.giden({ page, pageSize, ara, durum: suzgec.durum.join(','), modul: suzgec.modul.join(',') }),
        { ara: ['konu', 'alici'], sira: { sutun: 'tarih', yon: 'desc' }, hata: 'Gönderilen e-postalar okunamadı.', suzgec: { durum: { secenekler: secenekler(GONDERIM_DURUMU) }, modul: { secenekler: secenekler(MODUL) } } },
    );
    const yeniden = async (e: GidenEposta) => {
        try {
            await epostaApi.yeniden(e.id);
            showToast('E-posta bir dakika içinde yeniden gönderilecek.', 'success');
            await liste.yenile();
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'E-posta yeniden gönderilemedi.'), 'error');
        }
    };
    const ozet = liste.veri?.ozet;
    return (
        <div>
            <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                <StatCard title="Gönderilen" value={ozet?.gonderildi ?? 0} tone="info" icon={<CheckCircle size={20} />} {...liste.kart('durum', ['GONDERILDI'])} />
                <StatCard title="Bekleyen" value={ozet?.bekliyor ?? 0} tone="warning" icon={<Clock size={20} />} {...liste.kart('durum', ['BEKLIYOR'])} />
                <StatCard title="Gönderilemeyen" value={ozet?.gonderilemedi ?? 0} tone="danger" icon={<AlertTriangle size={20} />} {...liste.kart('durum', ['GONDERILEMEDI'])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<GidenEposta>
                data={liste.veri?.items ?? []} rowKey="id"
                columns={[
                    {
                        key: 'konu', header: 'E-posta', grow: true, align: 'left', sortable: false, baslik: true,
                        render: e => <div className="min-w-[260px]"><p className="cell-title">{e.konu ?? e.tur}</p><p className="cell-subtitle whitespace-normal">{e.kime ? [...e.kime, ...e.bilgi.map(b => `${b} (bilgi)`)].join(', ') : 'Alıcısı gizli'}</p></div>,
                    },
                    { key: 'tur', header: 'Tür', width: '220px', align: 'left', sortable: false, render: e => <span className="block whitespace-normal">{e.tur}</span> },
                    { key: 'tarih', header: 'Tarih', width: '150px', sortable: false, render: e => <span className="whitespace-nowrap tabular-nums">{formatDateTime(e.gonderim ?? e.tarih)}</span> },
                    {
                        key: 'durum', header: 'Durum', width: '230px', sortable: false,
                        render: e => <div className="flex flex-col items-center gap-1"><StatusBadge value={GONDERIM_DURUMU[e.durum]} />{e.hata && e.durum !== 'GONDERILDI' && <span className="whitespace-normal text-xs text-slate-500">{e.hata}</span>}</div>,
                    },
                    { key: 'actions', render: e => <TableActions items={[{ islem: 'yenidenGonder', hidden: e.durum !== 'GONDERILEMEDI', onClick: () => yeniden(e) }]} /> },
                ]}
                emptyIcon={Mail} emptyTitle="Gönderilen e-posta yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="e-posta"
            />
        </div>
    );
}
