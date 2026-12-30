'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertOctagon, ClipboardCheck, FileCheck, FileText, History, Layers } from 'lucide-react';
import KontrolPenceresi, { kontrolBilgisi } from '@/components/kontrol/KontrolPenceresi';
import TestFormPenceresi from '@/components/kontrol/TestFormPenceresi';
import TestPenceresi from '@/components/kontrol/TestPenceresi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { aralikAdi, EKSIKLIK_ADI, KONTROL_DURUMU, PUAN_ADI, riskSeviyesi, SONUC_ADI, TEST_ADI, TEST_TURU_ADI, type KontrolDetayi, type KontrolIslemi, type TestBilgisi } from '@/lib/kontrol';

const BASARILI: Record<KontrolIslemi, string> = { DUZENLE: 'Kontrol güncellendi.', YURURLUKTEN_KALDIR: 'Kontrol yürürlükten kaldırıldı.', YURURLUGE_AL: 'Kontrol yürürlüğe alındı.', SIL: 'Kontrol silindi.' };
const puan = (n: number | null) => (n ? `${n} - ${PUAN_ADI[n - 1]}` : 'Belirlenmedi');

export default function KontrolDetaySayfasi() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { user, yetkili } = useAuth();
    const { showToast } = useToast();
    const silindi = useRef(false);
    const [k, setK] = useState<KontrolDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'tests', 'deficiencies', 'assessments', 'history'] as const, 'details');
    const [testId, setTestId] = useState<string | null>(null);
    const [yeniTest, setYeniTest] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setK(await kontrolApi.kontrol(id));
        } catch (e) {
            setK(null);
            showToast(getUserErrorMessage(e, 'Kontrol okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(k?.code, k?.title);

    if (yukleniyor) return <LoadingState message="Kontrol yükleniyor..." />;
    if (!k) return <EmptyState icon={Layers} title="Kontrol bulunamadı" description="Kayıt silinmiş olabilir." />;

    const testBaslat = async (t: TestBilgisi) => {
        setBekliyor(true);
        try {
            const { id: yeni } = await kontrolApi.testEkle(id, t);
            showToast('Test başlatıldı. Kanıtını ekleyip onaya gönderebilirsiniz.', 'success');
            setYeniTest(false);
            setTestId(yeni);
            yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Test başlatılamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const testEdebilir = k.status === 'Aktif' && yetkili('CONTROL:TEST_EXECUTE') && k.ownerId !== user?.id;

    return (
        <div className="space-y-6">
            <div className="kayit-karti space-y-6">
                <div className="flex flex-wrap justify-between items-start gap-4">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <CodeBadge code={k.code} kopyala="Kontrol Kodu" />
                            <StatusBadge value={KONTROL_DURUMU[k.status]} />
                            {k.keyControl && <Badge variant="info">Anahtar Kontrol</Badge>}
                        </div>
                        <p className="text-xl font-bold text-slate-900">{k.title}</p>
                        {k.description && <p className="text-sm text-slate-600 whitespace-pre-line">{k.description}</p>}
                        {k.status === 'Pasif' && k.statusReason && <p className="text-sm text-slate-600">Yürürlükten kaldırma gerekçesi: {k.statusReason}</p>}
                    </div>
                    <div className="ml-auto flex flex-wrap items-start justify-end gap-2 max-sm:w-full max-sm:[&>button]:w-full">
                        <AkisIslemleri<KontrolIslemi, KontrolDetayi>
                            kayit={`${k.code} ${k.title}`} surum={JSON.stringify([k.id, k.status, k.islemler])} oku={async () => k} basarili={BASARILI} silmeAciklamasi=""
                            uygula={(islem, not) => kontrolApi.kontrolIslemi(id, islem, not).then(() => { silindi.current = islem === 'SIL'; })}
                            onDegisti={() => (silindi.current ? router.replace('/control/inventory') : yukle())}
                            aciklama={islem => (islem === 'YURURLUKTEN_KALDIR' ? 'Kontrol bundan sonra test edilmez ve birimden değerlendirmesi istenmez. Geçmiş testleri ve eksiklikleri saklanır.' : null)}
                            pencere={({ bekliyor: b, kapat, calistir }) => <KontrolPenceresi altBaslik={k.code} ilk={kontrolBilgisi(k)} bekliyor={b} onClose={kapat} onKaydet={y => calistir('DUZENLE', () => kontrolApi.kontrolGuncelle(id, y))} />}
                        />
                        {testEdebilir && <Button leftIcon={<ClipboardCheck size={16} />} onClick={() => setYeniTest(true)}>Test Başlat</Button>}
                    </div>
                </div>

                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                    tabs={[
                        { id: 'details', label: 'Detaylar', icon: FileText },
                        { id: 'tests', label: 'Testler', icon: ClipboardCheck, count: k.testler.length },
                        { id: 'deficiencies', label: 'Eksiklikler', icon: AlertOctagon, count: k.eksiklikler.length },
                        { id: 'assessments', label: 'Öz Değerlendirmeler', icon: FileCheck, count: k.degerlendirmeler.length },
                        { id: 'history', label: 'Geçmiş', icon: History },
                    ]}
                />

                {sekme === 'details' && (
                    <div className="space-y-6">
                        <DetailMetaGrid columns={4} items={[
                            { label: 'Birim', value: k.department },
                            { label: 'Kontrol Sorumlusu', value: k.owner?.displayName ?? 'Belirlenmedi' },
                            { label: 'Süreç', value: k.processName ?? '-' },
                            { label: 'İç Kontrol Bileşeni', value: k.component },
                            { label: 'Tür', value: k.type },
                            { label: 'Uygulama Biçimi', value: k.method },
                            { label: 'Uygulama Sıklığı', value: k.frequency },
                            { label: 'Test Aralığı', value: aralikAdi(k.testAraligi) },
                            { label: 'Son Test', value: k.sonTestTarihi ? <>{formatDate(k.sonTestTarihi)} <StatusBadge size="sm" value={SONUC_ADI[k.sonTestSonucu!]} /></> : 'Test edilmedi' },
                            { label: 'Sonraki Test', value: k.status === 'Aktif' ? formatDate(k.sonrakiTest) : '-' },
                            { label: 'Ekleyen', value: kimNeZaman(k.olusturan, k.created_at) },
                            { label: 'Dayanak', value: k.dayanak ?? '-' },
                        ]} />
                        <MetinBolumu baslik="Karşıladığı Risk">{k.riskTitle}</MetinBolumu>
                        <DetailMetaGrid columns={3} items={[
                            { label: 'Kontrol Olmasaydı Olasılık', value: puan(k.likelihood) },
                            { label: 'Kontrol Olmasaydı Etki', value: puan(k.impact) },
                            { label: 'Kontrol Olmasaydı Risk', value: k.likelihood && k.impact ? <StatusBadge type="risk" size="sm" value={riskSeviyesi(k.likelihood, k.impact)} /> : 'Belirlenmedi' },
                        ]} />
                    </div>
                )}
                {sekme === 'tests' && (
                    <DataTable
                        data={k.testler} rowKey="id" onRowClick={t => setTestId(t.id)}
                        columns={[
                            { key: 'testDate', header: 'Test Tarihi', type: 'date', width: '130px' },
                            { key: 'donemBas', header: 'Test Edilen Dönem', grow: true, align: 'left', render: t => `${formatDate(t.donemBas)} - ${formatDate(t.donemSon)}` },
                            { key: 'testType', header: 'Tür', width: '110px', render: t => TEST_TURU_ADI[t.testType] },
                            { key: 'tester.displayName', header: 'Testi Yapan', width: '170px', render: t => <span className="whitespace-nowrap">{t.tester.displayName}</span> },
                            { key: 'result', header: 'Sonuç', width: '130px', render: t => <StatusBadge value={t.result && SONUC_ADI[t.result]} /> },
                            { key: 'status', header: 'Durum', width: '140px', render: t => <StatusBadge value={TEST_ADI[t.status]} /> },
                            { key: 'actions', render: t => <TableActions items={[{ islem: 'incele', onClick: () => setTestId(t.id) }]} /> },
                        ]}
                        emptyIcon={ClipboardCheck} emptyTitle="Bu kontrol henüz test edilmedi" emptyDescription={k.sonrakiTest && k.status === 'Aktif' ? `İlk testin son tarihi: ${formatDate(k.sonrakiTest)}` : undefined}
                    />
                )}
                {sekme === 'deficiencies' && (
                    <DataTable
                        data={k.eksiklikler} rowKey="id" onRowClick={e => router.push(`/control/deficiencies/${e.id}`)}
                        columns={[
                            { key: 'code', header: 'Eksiklik No', type: 'code', width: '150px' },
                            { key: 'title', header: 'Eksiklik', grow: true, align: 'left' },
                            { key: 'severity', header: 'Risk Seviyesi', type: 'risk', width: '130px' },
                            { key: 'created_at', header: 'Açılış Tarihi', type: 'datetime', width: '160px' },
                            { key: 'status', header: 'Durum', width: '190px', render: e => <StatusBadge value={EKSIKLIK_ADI[e.status]} /> },
                            { key: 'actions', render: e => <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/control/deficiencies/${e.id}`) }]} /> },
                        ]}
                        emptyIcon={AlertOctagon} emptyTitle="Bu kontrolde eksiklik yok"
                    />
                )}
                {sekme === 'assessments' && (
                    <DataTable
                        data={k.degerlendirmeler} rowKey="id" onRowClick={d => router.push(`/control/rcsa/${d.assessment.id}`)}
                        columns={[
                            { key: 'assessment.donem', header: 'Dönem', width: '180px', align: 'left', render: d => d.assessment.donem },
                            { key: 'rating', header: 'Birimin Değerlendirmesi', width: '200px', render: d => <StatusBadge value={d.rating && SONUC_ADI[d.rating]} /> },
                            { key: 'justification', header: 'Açıklama', grow: true, align: 'left', render: d => <span className="text-sm font-normal text-slate-700">{d.justification ?? '-'}</span> },
                            { key: 'likelihood', header: 'Kalan Risk', width: '130px', render: d => (d.likelihood && d.impact ? <StatusBadge type="risk" value={riskSeviyesi(d.likelihood, d.impact)} /> : '-') },
                            { key: 'actions', render: d => <TableActions items={[{ islem: 'incele', onClick: () => router.push(`/control/rcsa/${d.assessment.id}`) }]} /> },
                        ]}
                        emptyIcon={FileCheck} emptyTitle="Onaylanmış öz değerlendirme yok"
                    />
                )}
                {sekme === 'history' && <HistoryTimeline logs={k.history} emptyMessage="Bu kontrolde henüz bir işlem yapılmamış." />}
            </div>

            {yeniTest && <TestFormPenceresi altBaslik={`${k.code} ${k.title}`} controlId={id} bekliyor={bekliyor} onClose={() => setYeniTest(false)} onKaydet={testBaslat} />}
            {testId && <TestPenceresi key={testId} id={testId} onClose={() => setTestId(null)} onDegisti={yukle} />}
        </div>
    );
}
