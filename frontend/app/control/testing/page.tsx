'use client';

import React, { Suspense, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertOctagon, CheckCircle2, ClipboardCheck, Clock, FileText } from 'lucide-react';
import TestFormPenceresi from '@/components/kontrol/TestFormPenceresi';
import TestPenceresi from '@/components/kontrol/TestPenceresi';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useDisaAktar from '@/hooks/useDisaAktar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { donemYaz, formatDate } from '@/lib/format-utils';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { SONUC_ADI, TEST_ADI, type KontrolTesti, type TestBilgisi } from '@/lib/kontrol';

export default function KontrolTestleriSayfasi() {
    return <Suspense fallback={<LoadingState message="Testler yükleniyor..." />}><KontrolTestleri /></Suspense>;
}

function KontrolTestleri() {
    const router = useRouter();
    const yol = usePathname();
    const adres = useSearchParams();
    const { showToast } = useToast();
    const [yeni, setYeni] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);
    const [birimler, setBirimler] = useState<string[]>([]);
    const acik = adres.get('id');
    const ac = (id: string | null) => router.replace(id ? `${yol}?id=${id}` : yol, { scroll: false });
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await kontrolApi.testler({ ...i, durum: suzgec.durum.join(','), sonuc: suzgec.testSonucu.join(','), birim: suzgec.birim.join(',') });
            setBirimler(veri.birimler);
            return veri;
        },
        {
            ara: ['kontrolKodu', 'kontrol', 'birim', 'kontrolor'], sira: { sutun: 'testDate', yon: 'desc' }, hata: 'Kontrol testleri okunamadı.',
            suzgec: { durum: { secenekler: secenekler(TEST_ADI), acilis: adres.get('durum')?.split(',') }, testSonucu: { secenekler: secenekler(SONUC_ADI), acilis: adres.get('sonuc')?.split(',') }, birim: { secenekler: secenekler(birimler) } },
        },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const baslat = async (t: TestBilgisi, controlId: string) => {
        setBekliyor(true);
        try {
            const { id } = await kontrolApi.testEkle(controlId, t);
            showToast('Test başlatıldı. Kanıtını ekleyip onaya gönderebilirsiniz.', 'success');
            setYeni(false);
            ac(id);
            liste.yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Test başlatılamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const disaAktar = useDisaAktar('Kontrol Testleri', liste.tumunuOku, t => ({
        'Kontrol Kodu': t.control.code, Kontrol: t.control.title, Birim: t.control.department, 'İncelenen Dönem': donemYaz(t.donemBas, t.donemSon), 'Test Tarihi': formatDate(t.testDate), Tür: t.testType, Yöntem: t.testMethod,
        'Evren Büyüklüğü': t.populationSize, 'Örneklem Büyüklüğü': t.sampleSize, 'Sapma Sayısı': t.deviationCount, 'Testi Yapan': t.tester.displayName, Sonuç: t.result ? SONUC_ADI[t.result] : '-', Durum: TEST_ADI[t.status],
    }));

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Hazırlanan" value={ozet?.taslak ?? '-'} icon={FileText} infoTooltip="Taslak ve iade edilmiş testler" {...liste.kart('durum', ['TASLAK', 'IADE'])} />
                <StatCard title="Onay Bekleyen" value={ozet?.onayda ?? '-'} icon={Clock} tone="warning" {...liste.kart('durum', ['ONAYDA'])} />
                <StatCard title="Etkin Bulunan" value={ozet?.etkin ?? '-'} icon={CheckCircle2} tone="success" infoTooltip="Yalnız onaylanmış testler sayılır" {...liste.kart('testSonucu', ['ETKIN'])} />
                <StatCard title="Etkin Bulunmayan" value={ozet?.etkinDegil ?? '-'} icon={AlertOctagon} tone="danger" infoTooltip="Etkin Değil ve Kısmen Etkin sonuçlu, onaylanmış testler" {...liste.kart('testSonucu', ['KISMEN_ETKIN', 'ETKIN_DEGIL'])} />
            </div>

            <PageToolbar cubuk={liste.cubuk} showExportButton onExportClick={disaAktar} showAddButton addButtonText="Yeni Test" addYetki="CONTROL:TEST_EXECUTE" onAddClick={() => setYeni(true)} />

            <DataTable<KontrolTesti>
                data={veri?.items ?? []} rowKey="id" onRowClick={t => ac(t.id)}
                columns={[
                    { key: 'code', header: 'Kontrol Kodu', width: '140px', render: t => <CodeBadge code={t.control.code} /> },
                    {
                        key: 'control.title', header: 'Kontrol', grow: true, align: 'left', render: t => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{t.control.title}</div>
                                <div className="text-xs font-normal text-slate-500 mt-0.5">{t.control.department}</div>
                            </div>
                        ),
                    },
                    { key: 'testDate', header: 'Test Tarihi', type: 'date', width: '130px', sortable: true },
                    { key: 'tester', header: 'Testi Yapan', width: '170px', render: t => <span className="whitespace-nowrap">{t.tester.displayName}</span> },
                    { key: 'result', header: 'Sonuç', width: '140px', sortable: true, render: t => <StatusBadge value={t.result && SONUC_ADI[t.result]} /> },
                    { key: 'status', header: 'Durum', width: '140px', sortable: true, render: t => <StatusBadge value={TEST_ADI[t.status]} /> },
                    { key: 'actions', render: t => <TableActions items={[{ islem: 'incele', onClick: () => ac(t.id) }]} /> },
                ]}
                emptyIcon={ClipboardCheck} emptyTitle="Kontrol testi yok" emptyDescription="Başlattığınız testler burada listelenir."
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="test"
            />

            {yeni && <TestFormPenceresi bekliyor={bekliyor} onClose={() => setYeni(false)} onKaydet={baslat} />}
            {acik && <TestPenceresi key={acik} id={acik} onClose={() => ac(null)} onDegisti={liste.yenile} />}
        </div>
    );
}
