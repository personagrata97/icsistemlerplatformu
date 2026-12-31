'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertOctagon, CalendarClock, ClipboardCheck, Layers, Library } from 'lucide-react';
import KontrolPenceresi from '@/components/kontrol/KontrolPenceresi';
import KutuphanePenceresi from '@/components/kontrol/KutuphanePenceresi';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useDisaAktar from '@/hooks/useDisaAktar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { gunu, secenekler } from '@/lib/alanlar';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { KONTROL_DURUMU, KONTROL_TURLERI, SONUC_ADI, TEST_DURUMU, type Kontrol, type KontrolBilgisi } from '@/lib/kontrol';

export default function KontrolEnvanteriSayfasi() {
    return <Suspense fallback={<LoadingState message="Kontroller yükleniyor..." />}><KontrolEnvanteri /></Suspense>;
}

function KontrolEnvanteri() {
    const router = useRouter();
    const adres = useSearchParams();
    const { showToast } = useToast();
    const [pencere, setPencere] = useState<'yeni' | 'kutuphane' | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const [birimler, setBirimler] = useState<string[]>([]);
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await kontrolApi.kontroller({ ...i, durum: suzgec.durum.join(','), test: suzgec.testDurumu.join(','), birim: suzgec.birim.join(','), tur: suzgec.kontrolTuru.join(',') });
            setBirimler(veri.birimler);
            return veri;
        },
        {
            ara: ['kontrolKodu', 'kontrol', 'surec', 'risk', 'birim'], sira: { sutun: 'code', yon: 'asc' }, hata: 'Kontroller okunamadı.',
            suzgec: {
                testDurumu: { secenekler: secenekler(TEST_DURUMU), acilis: adres.get('test')?.split(',') }, birim: { secenekler: secenekler(birimler) },
                kontrolTuru: { secenekler: secenekler(KONTROL_TURLERI) }, durum: { secenekler: secenekler(KONTROL_DURUMU), acilis: ['Aktif'] },
            },
        },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (k: Kontrol) => router.push(`/control/inventory/${k.id}`);
    const kaydet = async (k: KontrolBilgisi) => {
        setBekliyor(true);
        try {
            const { id, code } = await kontrolApi.kontrolEkle(k);
            showToast(`${code} numaralı kontrol eklendi.`, 'success');
            router.push(`/control/inventory/${id}`);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kontrol kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    const disaAktar = useDisaAktar('Kontrol Envanteri', liste.tumunuOku, k => ({
        'Kontrol Kodu': k.code, Kontrol: k.title, Açıklama: k.description, Süreç: k.processName, Risk: k.riskTitle, Dayanak: k.dayanak, Birim: k.department, 'Kontrol Sahibi': k.owner?.displayName, Tür: k.type, Yöntem: k.method, Sıklık: k.frequency,
        Bileşen: k.component, 'Anahtar Kontrol': k.keyControl ? 'Evet' : 'Hayır', Olasılık: k.likelihood, Etki: k.impact, 'Son Test Sonucu': k.sonTestSonucu ? SONUC_ADI[k.sonTestSonucu] : 'Test edilmedi', 'Son Test Tarihi': formatDate(k.sonTestTarihi),
        'Sonraki Test': k.status === 'Aktif' ? formatDate(k.sonrakiTest) : '-', Durum: KONTROL_DURUMU[k.status],
    }));
    const bugun = gunu(new Date());

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Yürürlükteki Kontrol" value={ozet?.aktif ?? '-'} icon={Layers} {...liste.kart('durum', ['Aktif'])} />
                <StatCard title="Test Tarihi Geçen" value={ozet?.geciken ?? '-'} icon={CalendarClock} tone="danger" {...liste.kart('testDurumu', ['GECIKEN'])} />
                <StatCard title="Hiç Test Edilmeyen" value={ozet?.hic ?? '-'} icon={ClipboardCheck} tone="warning" {...liste.kart('testDurumu', ['HIC'])} />
                <StatCard title="Etkin Bulunmayan" value={ozet?.etkinDegil ?? '-'} icon={AlertOctagon} tone="danger" infoTooltip="Son onaylı testinin sonucu Etkin Değil olan kontroller" {...liste.kart('testDurumu', ['ETKIN_DEGIL'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk} showExportButton onExportClick={disaAktar} showAddButton addButtonText="Yeni Kontrol" addYetki="CONTROL:CREATE" onAddClick={() => setPencere('yeni')}
                rightActions={<Button yetki="CONTROL:CREATE" variant="secondary" leftIcon={<Library size={18} />} onClick={() => setPencere('kutuphane')}>Kütüphaneden Ekle</Button>}
            />

            <DataTable<Kontrol>
                data={veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'code', header: 'Kontrol Kodu', width: '140px', sortable: true, render: k => <CodeBadge code={k.code} /> },
                    {
                        key: 'title', header: 'Kontrol', grow: true, align: 'left', sortable: true, render: k => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{k.title}</div>
                                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs font-normal text-slate-500">{k.riskTitle}{k.keyControl && <Badge size="sm" variant="info">Anahtar</Badge>}</div>
                            </div>
                        ),
                    },
                    {
                        key: 'department', header: 'Birim', width: '190px', align: 'left', sortable: true, render: k => (
                            <div>
                                <div className="text-sm text-slate-700">{k.department}</div>
                                {k.owner && <div className="text-xs text-slate-500">{k.owner.displayName}</div>}
                            </div>
                        ),
                    },
                    {
                        key: 'sonTestTarihi', header: 'Son Test', width: '140px', sortable: false, render: k => (k.sonTestSonucu ? (
                            <div className="space-y-1">
                                <StatusBadge size="sm" value={SONUC_ADI[k.sonTestSonucu]} />
                                <div className="text-xs text-slate-500">{formatDate(k.sonTestTarihi)}</div>
                            </div>
                        ) : <span className="text-sm text-slate-400 whitespace-nowrap">Test edilmedi</span>),
                    },
                    {
                        key: 'sonrakiTest', header: 'Sonraki Test', width: '130px', sortable: true, render: k => {
                            if (!k.sonrakiTest || k.status !== 'Aktif') return '-';
                            const gecti = gunu(k.sonrakiTest) < bugun;
                            return <span className={gecti ? 'text-sm font-semibold text-red-700' : 'text-sm text-slate-600'}>{formatDate(k.sonrakiTest)}{gecti && <span className="block text-xs">Gecikti</span>}</span>;
                        },
                    },
                    { key: 'status', header: 'Durum', width: '170px', sortable: true, render: k => <StatusBadge value={KONTROL_DURUMU[k.status]} /> },
                    { key: 'actions', render: k => <TableActions items={[{ islem: 'incele', onClick: () => ac(k) }]} /> },
                ]}
                emptyIcon={Layers} emptyTitle="Kontrol yok" emptyDescription="Yeni kontrol tanımlayın ya da hazır kontrollerden ekleyin."
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="kontrol"
            />

            {pencere === 'yeni' && <KontrolPenceresi bekliyor={bekliyor} onClose={() => setPencere(null)} onKaydet={kaydet} />}
            {pencere === 'kutuphane' && <KutuphanePenceresi onClose={() => setPencere(null)} onEklendi={liste.yenile} />}
        </div>
    );
}
