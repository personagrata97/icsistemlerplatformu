'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileCheck } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/EmptyState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { gunu, secenekler } from '@/lib/alanlar';
import { useBirimEkrani, useBirimKayitlari } from '@/lib/birim-ekrani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { portalApi, type PortalDegerlendirme } from '@/lib/portal-api';

const DURUM: Record<PortalDegerlendirme['status'], string> = { BIRIMDE: 'Yanıt Bekliyor', YANITLANDI: 'Gönderildi', ONAYLANDI: 'Onaylandı' };

/** Birimden istenen öz değerlendirmeler */
export default function DegerlendirmelerSayfasi() {
    const router = useRouter();
    const { kok } = useBirimEkrani();
    const [kayitlar, setKayitlar] = useState<PortalDegerlendirme[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try {
            setKayitlar(await portalApi.degerlendirmeler());
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Öz değerlendirmeler okunamadı.'));
        }
    }, []);
    useEffect(() => { yukle(); }, [yukle]);
    const { satirlar, birimYazar } = useBirimKayitlari(kayitlar, d => d.birim);
    const liste = useListe(satirlar, { ara: { donem: d => d.donem }, suzgec: { durum: { deger: d => d.status, secenekler: secenekler(DURUM) } }, yenile: yukle });
    const ac = (d: PortalDegerlendirme) => router.push(`${kok}/degerlendirme/${d.id}`);
    const bugun = gunu(new Date());

    if (hata) return <ErrorState message={hata} onRetry={yukle} />;
    return (
        <div className="space-y-6">
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<PortalDegerlendirme>
                data={liste.satirlar} loading={!kayitlar} rowKey="id" onRowClick={ac} paginated itemsPerPage={15} itemUnit="değerlendirme"
                columns={[
                    { key: 'donem', header: 'Dönem', grow: true, align: 'left', sortable: true },
                    ...(birimYazar ? [{ key: 'birim', header: 'Birim', align: 'left' as const, width: '220px', sortable: true }] : []),
                    { key: 'kontrol', header: 'Kontrol', width: '110px' },
                    {
                        key: 'sonTarih', header: 'Son Tarih', width: '140px', sortable: true, render: d => {
                            const gecti = d.status === 'BIRIMDE' && !!d.sonTarih && gunu(d.sonTarih) < bugun;
                            return <span className={gecti ? 'text-sm font-semibold text-red-700' : 'text-sm text-slate-600'}>{formatDate(d.sonTarih)}{gecti && <span className="block text-xs">Gecikti</span>}</span>;
                        },
                    },
                    { key: 'respondedAt', header: 'Gönderilme', width: '170px', render: d => (d.respondedAt ? formatDateTime(d.respondedAt) : '-') },
                    { key: 'status', header: 'Durum', width: '160px', render: d => <StatusBadge value={DURUM[d.status]} /> },
                    { key: 'actions', render: d => <TableActions items={[{ islem: 'incele', onClick: () => ac(d) }]} /> },
                ]}
                emptyIcon={FileCheck} emptyTitle="Biriminizden istenen öz değerlendirme yok" emptyDescription="Yeni bir dönem başlatıldığında burada görünür ve bildirim alırsınız."
                {...liste.tablo}
            />
        </div>
    );
}
