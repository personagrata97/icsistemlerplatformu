'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, MessageSquare, SearchCheck } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable, { Column } from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { ASAMA, Asama, Kaynak, KAYNAK_ADI, portalApi, PortalKaydi } from '@/lib/portal-api';

type Suzgec = Asama | 'GECIKEN' | null;

const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR');

export default function BirimPortaliPage() {
    const router = useRouter();
    const { user } = useAuth();
    const [kayitlar, setKayitlar] = useState<PortalKaydi[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const [arama, setArama] = useState('');
    const [suzgec, setSuzgec] = useState<Suzgec>(null);
    const [kaynak, setKaynak] = useState<Kaynak | 'HEPSI'>('HEPSI');

    const yukle = useCallback(async () => {
        try {
            setKayitlar(await portalApi.list());
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Kayıtlar yüklenemedi.'));
        }
    }, []);
    useEffect(() => { yukle(); }, [yukle]);

    const tumu = kayitlar ?? [];
    const uyar = (k: PortalKaydi, s: Suzgec) => s === null || (s === 'GECIKEN' ? k.gecikti : k.asama === s);
    const say = (s: Suzgec) => tumu.filter(k => uyar(k, s)).length;
    const gorunen = tumu.filter(k => uyar(k, suzgec) && (kaynak === 'HEPSI' || k.kaynak === kaynak) && kucuk(`${k.kod ?? ''} ${k.baslik}`).includes(kucuk(arama.trim())));
    const temizle = () => { setArama(''); setSuzgec(null); setKaynak('HEPSI'); };
    const kart = (s: Exclude<Suzgec, null>) => ({ value: kayitlar ? say(s) : '-', active: suzgec === s, onClick: () => setSuzgec(suzgec === s ? null : s) });

    const kolonlar: Column<PortalKaydi>[] = [
        {
            key: 'baslik', header: 'Kayıt', align: 'left', sortable: true,
            render: k => (
                <div className="space-y-1">
                    <div className="font-semibold text-slate-900">{k.baslik}</div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">{k.kod && <CodeBadge code={k.kod} />}{KAYNAK_ADI[k.kaynak]}</div>
                </div>
            ),
        },
        { key: 'seviye', header: 'Önem', type: 'risk', sortable: true, width: '110px' },
        { key: 'tebligTarihi', header: 'Tebliğ', type: 'date', sortable: true, width: '120px' },
        {
            key: 'sonTarih', header: 'Son Tarih', type: 'date', sortable: true, width: '150px',
            render: k => k.sonTarih ? <span className={k.gecikti ? 'font-bold text-rose-700' : ''}>{formatDate(k.sonTarih)}{k.gecikti && <span className="block text-xs">Gecikti</span>}</span> : '-',
        },
        { key: 'asama', header: 'Durum', width: '150px', sortable: true, sortValue: k => ASAMA[k.asama].ad, render: k => <Badge variant={ASAMA[k.asama].renk}>{ASAMA[k.asama].ad}</Badge> },
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Birime İletilenler" subtitle={`${user?.department ?? 'Biriminiz'} birimine iletilen bulgu, kontrol eksikliği ve risk uyarıları`} />
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard title="Yanıt Bekleyen" icon={MessageSquare} tone="danger" {...kart('YANIT_BEKLIYOR')} />
                <StatCard title="Geciken" icon={AlertTriangle} tone="critical" {...kart('GECIKEN')} />
                <StatCard title="Aksiyonu Süren" icon={Clock} tone="warning" {...kart('AKSIYONDA')} />
                <StatCard title="İncelenen" icon={SearchCheck} tone="info" {...kart('INCELEMEDE')} />
                <StatCard title="Kapanan" icon={CheckCircle2} tone="success" {...kart('KAPANDI')} />
            </div>
            <SegmentedTabs
                activeTab={kaynak}
                onChange={id => setKaynak(id as Kaynak | 'HEPSI')}
                tabs={[
                    { id: 'HEPSI', label: 'Tümü', count: tumu.length },
                    ...(Object.keys(KAYNAK_ADI) as Kaynak[]).map(k => ({ id: k, label: KAYNAK_ADI[k], count: tumu.filter(x => x.kaynak === k).length })),
                ]}
            />
            <PageToolbar searchPlaceholder="Başlık veya kod ara..." searchValue={arama} onSearchChange={setArama} onRefresh={yukle} />
            {hata ? <ErrorState message={hata} onRetry={yukle} /> : (
                <DataTable
                    columns={kolonlar}
                    data={gorunen}
                    loading={kayitlar === null}
                    rowKey={k => `${k.kaynak}-${k.id}`}
                    onRowClick={k => router.push(`/portal/${k.kaynak}/${k.id}`)}
                    emptyTitle="Biriminize iletilmiş kayıt yok"
                    emptyDescription="Yeni bir kayıt iletildiğinde burada görünür ve bildirim alırsınız."
                    hasActiveFilters={suzgec !== null || kaynak !== 'HEPSI' || arama !== ''}
                    onClearFilters={temizle}
                    searchTerm={arama}
                    paginated
                    itemsPerPage={15}
                />
            )}
        </div>
    );
}
