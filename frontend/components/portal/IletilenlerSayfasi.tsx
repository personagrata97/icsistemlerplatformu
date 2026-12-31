'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, MessageSquare, SearchCheck } from 'lucide-react';
import SupheBildirDugmesi from '@/components/shared/SupheBildirDugmesi';
import Badge from '@/components/ui/Badge';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable, { Column } from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/EmptyState';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { ASAMA, Asama, Kaynak, KAYNAK_ADI, portalApi, PortalKaydi } from '@/lib/portal-api';
import { useBirimEkrani, useBirimKayitlari } from '@/lib/birim-ekrani';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';

/** Birime iletilen bulgu, eksiklik ve uyarılar */
export default function IletilenlerSayfasi() {
    const router = useRouter();
    const { kok } = useBirimEkrani();
    const [kayitlar, setKayitlar] = useState<PortalKaydi[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);

    const yukle = useCallback(async () => {
        try {
            setKayitlar(await portalApi.list());
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Kayıtlar yüklenemedi.'));
        }
    }, []);
    useEffect(() => { yukle(); }, [yukle]);

    const { satirlar: tumu, birimYazar } = useBirimKayitlari(kayitlar, k => k.birim);
    const liste = useListe(tumu, {
        ara: { kayitNo: k => k.kod, baslik: k => k.baslik },
        suzgec: { kaynak: { deger: k => k.kaynak, secenekler: secenekler(KAYNAK_ADI) }, durum: { deger: k => [k.asama, ...(k.gecikti ? ['GECIKEN'] : [])], secenekler: [...(Object.keys(ASAMA) as Asama[]).map(a => ({ value: a as string, label: ASAMA[a].ad })), { value: 'GECIKEN', label: 'Geciken' }] } },
        yenile: yukle,
    });
    const kart = (s: Asama | 'GECIKEN') => ({ value: kayitlar ? liste.say('durum', [s]) : '-', ...liste.kart('durum', [s]) });

    const ac = (k: PortalKaydi) => router.push(`${kok}/${k.kaynak}/${k.id}`);
    const kolonlar: Column<PortalKaydi>[] = [
        {
            key: 'baslik', header: 'Kayıt', align: 'left', sortable: true, grow: true,
            render: k => (
                <div className="space-y-1">
                    <div className="font-semibold text-slate-900">{k.baslik}</div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">{k.kod && <CodeBadge code={k.kod} />}{KAYNAK_ADI[k.kaynak]}{birimYazar && ` · ${k.birim}`}</div>
                </div>
            ),
        },
        { key: 'seviye', header: 'Risk Seviyesi', type: 'risk', sortable: true, width: '140px' },
        { key: 'tebligTarihi', header: 'Tebliğ Tarihi', type: 'datetime', sortable: true, width: '160px' },
        {
            key: 'sonTarih', header: 'Son Tarih', type: 'date', sortable: true, width: '150px',
            render: k => k.sonTarih ? <span className={k.gecikti ? 'font-bold text-red-700' : ''}>{formatDate(k.sonTarih)}{k.gecikti && <span className="block text-xs">Gecikti</span>}</span> : '-',
        },
        { key: 'asama', header: 'Durum', width: '150px', sortable: true, sortValue: k => ASAMA[k.asama].ad, render: k => <Badge variant={ASAMA[k.asama].renk}>{ASAMA[k.asama].ad}</Badge> },
        { key: 'actions', render: k => <TableActions items={[{ islem: 'incele', onClick: () => ac(k) }]} /> },
    ];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard title="Yanıt Bekleyen" icon={MessageSquare} tone="warning" {...kart('YANIT_BEKLIYOR')} />
                <StatCard title="Geciken" icon={AlertTriangle} tone="danger" {...kart('GECIKEN')} />
                <StatCard title="Aksiyonu Süren" icon={Clock} {...kart('AKSIYONDA')} />
                <StatCard title="İncelenen" icon={SearchCheck} {...kart('INCELEMEDE')} />
                <StatCard title="Kapanan" icon={CheckCircle2} tone="success" {...kart('KAPANDI')} />
            </div>
            <SegmentedTabs
                activeTab={liste.suzgec.kaynak.length === 1 ? liste.suzgec.kaynak[0] : 'HEPSI'}
                onChange={id => liste.suz('kaynak', id === 'HEPSI' ? [] : [id])}
                tabs={[
                    { id: 'HEPSI', label: 'Tümü', count: tumu.length },
                    ...(Object.keys(KAYNAK_ADI) as Kaynak[]).map(k => ({ id: k, label: KAYNAK_ADI[k], count: tumu.filter(x => x.kaynak === k).length })),
                ]}
            />
            {/* İç sistemler çalışanı aynı düğmeyi Çalışma Alanım sayfasında bulur. */}
            <PageToolbar cubuk={liste.cubuk} rightActions={kok === '/portal' && <SupheBildirDugmesi />} />
            {hata ? <ErrorState message={hata} onRetry={yukle} /> : (
                <DataTable
                    data={liste.satirlar}
                    columns={kolonlar}
                    loading={kayitlar === null}
                    rowKey={k => `${k.kaynak}-${k.id}`}
                    onRowClick={ac}
                    emptyTitle="Biriminize iletilmiş kayıt yok"
                    emptyDescription="Yeni bir kayıt iletildiğinde burada görünür ve bildirim alırsınız."
                    paginated
                    itemsPerPage={15}
                    {...liste.tablo}
                />
            )}
        </div>
    );
}
