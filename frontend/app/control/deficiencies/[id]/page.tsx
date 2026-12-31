'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, FileText, History, ListChecks } from 'lucide-react';
import EksiklikIslemleri from '@/components/kontrol/EksiklikIslemleri';
import KaydinRiskKabulleri from '@/components/risk-kabulu/KaydinRiskKabulleri';
import AksiyonPenceresi from '@/components/shared/aksiyon/AksiyonPenceresi';
import AksiyonTermini from '@/components/shared/aksiyon/AksiyonTermini';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { AKSIYON_DURUMU } from '@/lib/aksiyon';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { EKSIKLIK_ADI, type EksiklikDetayi } from '@/lib/kontrol';
import { eksiklikKaydi, KONTROL_AKSIYON_KURALLARI } from '@/lib/kontrol-aksiyon-kurallari';
import { GORUS_ADI, type Gorus } from '@/lib/portal-api';

export default function EksiklikDetaySayfasi() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [e, setE] = useState<EksiklikDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'actions', 'history'] as const, 'details');
    const [aksiyonId, setAksiyonId] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try {
            setE(await kontrolApi.eksiklik(id));
        } catch (hata) {
            setE(null);
            showToast(getUserErrorMessage(hata, 'Kontrol eksikliği okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(e?.code, e?.title);

    if (yukleniyor) return <LoadingState message="Eksiklik yükleniyor..." />;
    if (!e) return <EmptyState icon={AlertOctagon} title="Eksiklik bulunamadı" description="Kayıt silinmiş olabilir." />;

    // Üst yönetim kararı yalnızca uzlaşılamayan ya da yanıtlanmayan eksikliğin adımıdır.
    const kararda = e.status === 'UST_YONETIMDE' || !!e.kararTarihi;
    const adimlar = ['TASLAK', 'BIRIMDE', ...(e.riskKabul ? [] : [...(kararda && !e.unitResponse ? [] : ['YANITLANDI']), ...(kararda ? ['UST_YONETIMDE'] : []), 'AKSIYONDA']), 'KAPANDI'];
    const secili = e.aksiyonlar.find(a => a.id === aksiyonId);
    const planOnerisi = e.status === 'YANITLANDI' && e.aksiyonlar.length > 0;

    return (
        <div className="space-y-6">
            <div className="kayit-karti space-y-6">
                {e.status !== 'IPTAL' && <WorkflowStepper steps={adimlar.map(a => EKSIKLIK_ADI[a])} currentIndex={adimlar.indexOf(e.status)} />}

                <div className={`flex flex-wrap justify-between items-start gap-4 ${e.status !== 'IPTAL' ? 'pt-5 border-t border-slate-100' : ''}`}>
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <CodeBadge code={e.code} kopyala="Eksiklik No" />
                            <StatusBadge value={e.severity} type="risk" />
                            <StatusBadge value={EKSIKLIK_ADI[e.status]} />
                        </div>
                        <p className="text-xl font-bold text-slate-900">{e.title}</p>
                        <KayitBaglantisi href={`/control/inventory/${e.control.id}`} kod={e.control.code} ad={e.control.title} className="text-sm" />
                    </div>
                    <EksiklikIslemleri eksiklik={e} onDegisti={yukle} />
                </div>

                {e.status === 'BIRIMDE' && e.returnReason && <Alert title="Birimin yeni yanıtı bekleniyor" description={e.returnReason} />}

                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                    tabs={[
                        { id: 'details', label: 'Detaylar', icon: FileText },
                        { id: 'actions', label: 'Aksiyonlar', icon: ListChecks, count: e.aksiyonlar.length },
                        { id: 'history', label: 'Geçmiş', icon: History },
                    ]}
                />

                {sekme === 'details' && (
                    <div className="space-y-6">
                        <DetailMetaGrid columns={4} items={[
                            { label: 'Birim', value: e.responsibleUnit },
                            { label: 'Birimdeki Sorumlu', value: e.responsibleUser?.displayName ?? '-' },
                            { label: 'Açan', value: kimNeZaman(e.createdBy.displayName, e.created_at) },
                            { label: 'Son Yanıt Tarihi', value: e.replyDeadline ? formatDate(e.replyDeadline) : '-' },
                            ...(e.test ? [{ label: 'Kaynak', value: <KayitBaglantisi href={`/control/testing?id=${e.test.id}`} ad={`${formatDate(e.test.testDate)} tarihli test`} />, colSpan: 2 as const }] : []),
                            ...(e.assessmentItem ? [{ label: 'Kaynak', value: <KayitBaglantisi href={`/control/rcsa/${e.assessmentItem.assessment.id}`} ad={`${e.assessmentItem.assessment.donem} öz değerlendirmesi`} />, colSpan: 2 as const }] : []),
                        ]} />
                        <MetinBolumu baslik="Tespit">{e.description}</MetinBolumu>
                        <MetinBolumu baslik="Kök Neden">{e.rootCause}</MetinBolumu>
                        <MetinBolumu baslik="Öneri">{e.recommendation}</MetinBolumu>
                        {e.unitResponse && (
                            <MetinBolumu baslik={e.status === 'BIRIMDE' ? 'Birimin İade Edilen Yanıtı' : 'Birimin Yanıtı'} alt={[GORUS_ADI[e.unitResponse as Gorus], kimNeZaman(e.yanitlayan?.displayName, e.unitRespondedAt)].join(' · ')}>
                                {e.unitResponseReason ?? 'Açıklama yazılmadı.'}
                            </MetinBolumu>
                        )}
                        <MetinBolumu baslik="İç Kontrolün Görüşü">{e.yanitDegerlendirmesi}</MetinBolumu>
                        {e.kararTarihi && !e.riskKabul && (
                            <MetinBolumu baslik="Üst Yönetim Kararı" alt={['Aksiyon alınacak', e.kararMakami, formatDate(e.kararTarihi)].filter(Boolean).join(' · ')}>{e.kararGerekcesi}</MetinBolumu>
                        )}
                        <MetinBolumu baslik={e.status === 'IPTAL' ? 'Geri Çekme Gerekçesi' : 'Kapanış Değerlendirmesi'} alt={kimNeZaman(e.closedBy?.displayName, e.closedAt)}>{e.closingRemarks}</MetinBolumu>
                        <KaydinRiskKabulleri kaynak="KONTROL" kayitId={e.id} surum={e.status} onDegisti={yukle} />
                    </div>
                )}
                {sekme === 'actions' && (
                    <div className="space-y-4">
                        {planOnerisi && <Alert title="Bunlar birimin önerdiği aksiyonlardır." description="Yeterliyse planı kabul edin, değilse yanıtı iade edin." />}
                        <DataTable
                            data={e.aksiyonlar} rowKey="id" onRowClick={a => setAksiyonId(a.id)}
                            columns={[
                                {
                                    key: 'aksiyonTanimi', header: 'Aksiyon', grow: true, align: 'left', render: a => (
                                        <div>
                                            <div className="text-sm font-semibold text-slate-900 line-clamp-2">{a.aksiyonTanimi}</div>
                                            <div className="text-xs font-normal text-slate-500 mt-0.5">Ekleyen: {a.olusturan.displayName}</div>
                                        </div>
                                    ),
                                },
                                { key: 'sorumlu', header: 'Sorumlu', width: '180px', render: a => a.sorumlu ?? '-' },
                                { key: 'terminTarihi', header: 'Termin', width: '140px', render: a => <AksiyonTermini aksiyon={a} /> },
                                { key: 'durum', header: 'Durum', width: '170px', render: a => <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                                { key: 'actions', render: a => <TableActions items={[{ islem: 'incele', onClick: () => setAksiyonId(a.id) }]} /> },
                            ]}
                            emptyIcon={ListChecks} emptyTitle="Aksiyon yok" emptyDescription="Birim, eksikliği yanıtlarken aksiyon planını da bildirir."
                        />
                    </div>
                )}
                {sekme === 'history' && <HistoryTimeline logs={e.history} emptyMessage="Bu eksiklikte henüz bir işlem yapılmamış." />}
            </div>

            {secili && (
                <AksiyonPenceresi
                    key={secili.id} aksiyon={secili} kayit={{ ...eksiklikKaydi(e), sonuclandi: e.status !== 'AKSIYONDA', adres: undefined }} kurallar={KONTROL_AKSIYON_KURALLARI}
                    onClose={() => setAksiyonId(null)} onDegisti={yukle}
                />
            )}
        </div>
    );
}
