'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, BellDot, CheckCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import EmptyState, { NoResultsState } from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import Pagination from '@/components/ui/Pagination';
import StatCard from '@/components/ui/StatCard';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { bildirimApi, bildirimDinle } from '@/lib/bildirim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import BildirimSatiri from './BildirimSatiri';

const DURUMLAR = [{ value: 'OKUNMADI', label: 'Okunmadı' }, { value: 'OKUNDU', label: 'Okundu' }, { value: 'DIKKAT', label: 'Dikkat gerektiriyor' }];

export default function ModuleNotificationsPage({ module }: { module: 'audit' | 'control' | 'risk' | 'sanction' }) {
    const { showToast } = useToast();
    const [konular, setKonular] = useState<string[]>([]);
    const liste = useSunucuListesi(
        async ({ page, pageSize, ara, suzgec }) => {
            const sonuc = await bildirimApi.listele({ module, page, pageSize, ara, durum: suzgec.durum.join(','), konu: suzgec.konu.join(',') });
            setKonular(sonuc.konular);
            return sonuc;
        },
        {
            ara: ['baslik', 'aciklama'], sira: { sutun: 'createdAt', yon: 'desc' }, hata: 'Bildirimler okunamadı.',
            suzgec: { durum: { secenekler: DURUMLAR }, konu: { secenekler: secenekler(konular) } },
        },
    );
    const { veri, yenile, tablo } = liste;
    useEffect(() => bildirimDinle(yenile), [yenile]);

    const hepsiniOku = () => bildirimApi.hepsiniOku(module).then(() => showToast('Bütün bildirimler okundu işaretlendi.', 'success')).catch(e => showToast(getUserErrorMessage(e), 'error'));

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                <StatCard title="Tüm Bildirimler" value={veri?.ozet.toplam} icon={Bell} tone="info" active={!liste.suzulu} onClick={liste.temizle} />
                <StatCard title="Okunmamış" value={veri?.ozet.okunmamis} icon={BellDot} tone="warning" {...liste.kart('durum', ['OKUNMADI'])} />
                <StatCard title="Dikkat Gerektiren" value={veri?.ozet.dikkat} icon={AlertTriangle} tone="danger" infoTooltip="Okunmamış bildirimlerden işlem bekleyen, iade edilen ya da süresi geçenler" {...liste.kart('durum', ['DIKKAT'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
                rightActions={<Button variant="secondary" leftIcon={<CheckCheck size={16} />} disabled={!!veri && !veri.ozet.okunmamis && 'Okunmamış bildiriminiz yok.'} bekle={!veri} onClick={hepsiniOku}>Tümünü Okundu İşaretle</Button>}
            />

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {!veri ? <LoadingState message="Bildirimler yükleniyor..." />
                    : veri.items.length ? (
                        <>
                            <div className="divide-y divide-slate-100">{veri.items.map(b => <BildirimSatiri key={b.id} bildirim={b} />)}</div>
                            <Pagination currentPage={tablo.currentPage} totalItems={veri.total} itemsPerPage={tablo.itemsPerPage} onPageChange={tablo.onPageChange} itemUnit="bildirim" />
                        </>
                    ) : liste.suzulu ? <NoResultsState searchTerm={liste.arama} onClear={liste.temizle} />
                        : <EmptyState icon={Bell} title="Bildirim yok" description="Sizi ilgilendiren bir işlem olduğunda burada görünür." />}
            </div>
        </div>
    );
}
