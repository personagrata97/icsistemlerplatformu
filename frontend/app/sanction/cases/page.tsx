'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, FileText, Gavel, ScanSearch, Search } from 'lucide-react';
import SuphePenceresi from '@/components/shared/SuphePenceresi';
import KalanSure from '@/components/shared/KalanSure';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import MoneyText from '@/components/ui/MoneyText';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { VAKA_ADI, VAKA_KAYNAGI, VAKA_SURESI, vakaApi, type VakaKisisi, type VakaSatiri } from '@/lib/vaka-api';

export default function SupheliIslemlerSayfasi() {
    return <Suspense fallback={<LoadingState message="Şüpheli işlemler yükleniyor..." />}><SupheliIslemler /></Suspense>;
}

function SupheliIslemler() {
    const router = useRouter();
    const adres = useSearchParams();
    const { showToast } = useToast();
    const [yeni, setYeni] = useState(false);
    const [taraniyor, setTaraniyor] = useState(false);
    const [sorumlular, setSorumlular] = useState<VakaKisisi[]>([]);
    const acilis = (ad: string) => adres.get(ad)?.split(',');
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await vakaApi.liste({ ...i, durum: suzgec.durum.join(','), sure: suzgec.bildirimSuresi.join(','), kaynak: suzgec.kaynak.join(','), sorumlu: suzgec.sorumlu.join(',') });
            setSorumlular(veri.sorumlular);
            return veri;
        },
        {
            ara: ['vakaNo', 'ad', 'masakKayitNo'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Şüpheli işlemler okunamadı.',
            suzgec: {
                durum: { secenekler: secenekler(VAKA_ADI), acilis: acilis('durum') }, bildirimSuresi: { secenekler: secenekler(VAKA_SURESI), acilis: acilis('sure') },
                kaynak: { secenekler: secenekler(VAKA_KAYNAGI) }, sorumlu: { secenekler: [{ value: 'YOK', label: 'Atanmadı' }, ...sorumlular.map(k => ({ value: k.id, label: k.displayName }))], acilis: acilis('sorumlu') },
            },
        },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (v: VakaSatiri) => router.push(`/sanction/cases/${v.id}`);
    const tara = async () => {
        setTaraniyor(true);
        try {
            const { yeniUyari, yeniVaka } = await vakaApi.tara();
            showToast(!yeniUyari ? 'Tarama bitti, yeni uyarı yok.' : `Tarama bitti: ${yeniUyari} yeni uyarı${yeniVaka ? `, ${yeniVaka} yeni vaka` : ''}.`, yeniUyari ? 'warning' : 'success');
            await liste.yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Tarama yapılamadı.'), 'error');
        } finally {
            setTaraniyor(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
                <StatCard title="İncelenen" value={ozet?.incelemede ?? '-'} icon={Search} {...liste.kart('durum', ['INCELEMEDE'])} />
                <StatCard title="Karar Bekleyen" value={ozet?.kararda ?? '-'} icon={Gavel} tone="warning" {...liste.kart('durum', ['KARARDA'])} />
                <StatCard title="Bildirimi Hazırlanan" value={ozet?.hazirlikta ?? '-'} icon={FileText} infoTooltip="Bildirim kararı verilmiş, MASAK’a henüz gönderilmemiş vakalar" {...liste.kart('durum', ['HAZIRLIK', 'HAZIR'])} />
                <StatCard title="Son 2 İş Günü" value={ozet?.yaklasan ?? '-'} icon={Clock} tone="warning" infoTooltip="Bildirim süresinin dolmasına en çok 2 iş günü kalan vakalar" {...liste.kart('bildirimSuresi', ['YAKLASIYOR'])} />
                <StatCard title="Süresi Geçen" value={ozet?.geciken ?? '-'} icon={AlertTriangle} tone="danger" {...liste.kart('bildirimSuresi', ['GECIKTI'])} />
                <StatCard title="Bildirilen" value={ozet?.bildirilen ?? '-'} icon={CheckCircle2} tone="success" {...liste.kart('durum', ['BILDIRILDI'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk} showAddButton addButtonText="Yeni Vaka" addYetki="SANCTION:CASE_WORK" onAddClick={() => setYeni(true)}
                rightActions={<Button variant="secondary" yetki="SANCTION:CASE_WORK" isLoading={taraniyor} leftIcon={<ScanSearch size={16} />} onClick={tara}>Taramayı Başlat</Button>}
            />

            <DataTable<VakaSatiri>
                data={veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'no', header: 'Vaka No', width: '150px', sortable: true, render: v => <CodeBadge code={v.no} /> },
                    {
                        key: 'konu', header: 'Kişi ya da Kuruluş', grow: true, align: 'left', sortable: true, render: v => (
                            <div>
                                <div className="line-clamp-1 text-sm font-semibold text-slate-900">{v.konu}</div>
                                <div className="mt-0.5 line-clamp-1 text-xs font-normal text-slate-500">{v.nedenler.join(', ')}{v.ilkVakaId && ' · Ek bildirim'}</div>
                            </div>
                        ),
                    },
                    { key: 'tutar', header: 'En Yüksek Tutar', width: '160px', align: 'right', render: v => (v.tutar ? <MoneyText value={v.tutar} /> : '-') },
                    { key: 'sure', header: 'Bildirim Süresi', width: '170px', render: v => <KalanSure sure={v.sure} bitis={v.bildirimTarihi} bitisAdi="Bildirildi" /> },
                    { key: 'sorumlu', header: 'Sorumlu', width: '170px', align: 'left', render: v => <span className="whitespace-nowrap text-sm text-slate-700">{v.sorumlu?.displayName ?? 'Atanmadı'}</span> },
                    { key: 'durum', header: 'Durum', width: '190px', sortable: true, render: v => <StatusBadge value={VAKA_ADI[v.durum]} /> },
                    { key: 'actions', render: v => <TableActions items={[{ islem: 'incele', onClick: () => ac(v) }]} /> },
                ]}
                emptyIcon={CheckCircle2} emptyTitle="Vaka yok" emptyDescription="Taramanın bulduğu ve çalışanların bildirdiği şüpheli işlemler burada listelenir."
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="vaka"
            />
            {yeni && <SuphePenceresi vaka onClose={() => setYeni(false)} onAcildi={id => router.push(`/sanction/cases/${id}`)} />}
        </div>
    );
}
