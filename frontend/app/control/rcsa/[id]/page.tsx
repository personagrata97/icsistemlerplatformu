'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileCheck, FileText, History } from 'lucide-react';
import EksiklikFormPenceresi from '@/components/kontrol/EksiklikFormPenceresi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import SurePenceresi from '@/components/shared/SurePenceresi';
import { useToast } from '@/components/Toast';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { DEGERLENDIRME_ADI, riskSeviyesi, SONUC_ADI, type DegerlendirmeDetayi, type DegerlendirmeIslemi, type DegerlendirmeSatiri, type EksiklikBilgisi } from '@/lib/kontrol';

const BASARILI: Record<DegerlendirmeIslemi, string> = {
    IPTAL_ET: 'Öz değerlendirme iptal edildi.', SURE_DEGISTIR: 'Son tarih değiştirildi ve birime bildirildi.', IADE_ET: 'Öz değerlendirme birime iade edildi.', ONAYLA: 'Öz değerlendirme onaylandı.', YENIDEN_AC: 'Öz değerlendirme birime yeniden açıldı.',
};
const risk = (o: number | null, e: number | null) => (o && e ? <StatusBadge type="risk" value={riskSeviyesi(o, e)} /> : <span className="text-sm text-slate-400">-</span>);

export default function DegerlendirmeDetaySayfasi() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { showToast } = useToast();
    const [d, setD] = useState<DegerlendirmeDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'history'] as const, 'details');
    const [eksiklik, setEksiklik] = useState<DegerlendirmeSatiri | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const yukle = useCallback(async () => {
        try {
            setD(await kontrolApi.degerlendirme(id));
        } catch (e) {
            setD(null);
            showToast(getUserErrorMessage(e, 'Öz değerlendirme okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(d?.department, d?.donem);

    if (yukleniyor) return <LoadingState message="Öz değerlendirme yükleniyor..." />;
    if (!d) return <EmptyState icon={FileCheck} title="Öz değerlendirme bulunamadı" />;

    const ad = `${d.department}, ${d.donem}`;
    const eksiklikAc = async (e: EksiklikBilgisi) => {
        if (!eksiklik) return;
        setBekliyor(true);
        try {
            const { id: yeni, code } = await kontrolApi.eksiklikAc({ controlId: eksiklik.controlId, assessmentItemId: eksiklik.id }, e);
            showToast(`${code} numaralı eksiklik açıldı.`, 'success');
            router.push(`/control/deficiencies/${yeni}`);
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Eksiklik açılamadı.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
                <div className="flex flex-wrap justify-between items-start gap-4">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <StatusBadge value={DEGERLENDIRME_ADI[d.status]} />
                        <p className="text-xl font-bold text-slate-900">{d.department}</p>
                        <p className="text-sm text-slate-600">{d.donem} öz değerlendirmesi</p>
                    </div>
                    <AkisIslemleri<DegerlendirmeIslemi, DegerlendirmeDetayi>
                        kayit={ad} surum={JSON.stringify([d.id, d.status, d.islemler])} oku={async () => d} uygula={(islem, not) => kontrolApi.degerlendirmeIslemi(id, islem, not)} basarili={BASARILI} silmeAciklamasi="" onDegisti={yukle}
                        aciklama={islem => (islem === 'IADE_ET' ? 'Değerlendirme birime geri döner; birim gerekçenizi görür ve düzeltip yeniden gönderir.' : islem === 'YENIDEN_AC' ? 'Onay kalkar ve değerlendirme birime döner; birim cevaplarını düzeltip yeniden gönderir.' : null)}
                        pencere={({ secilen, bekliyor: b, kapat, calistir }) => <SurePenceresi baslik={secilen.ad} altBaslik={ad} tarih={d.sonTarih} bekliyor={b} onClose={kapat} onKaydet={s => calistir('SURE_DEGISTIR', () => kontrolApi.degerlendirmeSuresi(id, s))} />}
                    />
                </div>

                {d.returnReason && (d.status === 'BIRIMDE' || d.status === 'IPTAL') && <Alert variant="warning" title={d.status === 'IPTAL' ? 'Öz değerlendirme iptal edildi.' : 'Öz değerlendirme birime geri gönderildi.'} description={d.returnReason} />}

                <DetailMetaGrid columns={4} items={[
                    { label: 'Başlatan', value: kimNeZaman(d.requestedBy.displayName, d.created_at) },
                    { label: 'Son Yanıt Tarihi', value: formatDate(d.sonTarih) },
                    { label: 'Yanıtlayan', value: kimNeZaman(d.respondedBy?.displayName, d.respondedAt) },
                    { label: 'Onaylayan', value: d.status === 'ONAYLANDI' ? kimNeZaman(d.reviewer?.displayName, d.reviewedAt) : '-' },
                ]} />

                <SegmentedTabs activeTab={sekme} onChange={s => setSekme(s as typeof sekme)} tabs={[{ id: 'details', label: 'Kontroller', icon: FileText, count: d.items.length }, { id: 'history', label: 'Geçmiş', icon: History }]} />

                {sekme === 'details' && (
                    <DataTable<DegerlendirmeSatiri>
                        data={d.items} rowKey="id" paginated itemsPerPage={20} itemUnit="kontrol"
                        columns={[
                            {
                                key: 'control.title', header: 'Kontrol', grow: true, align: 'left', render: s => (
                                    <div className="space-y-1">
                                        <KayitBaglantisi href={`/control/inventory/${s.control.id}`} kod={s.control.code} ad={s.control.title} className="text-sm" />
                                        {s.justification && <p className="text-xs font-normal text-slate-600 whitespace-pre-line">{s.justification}</p>}
                                    </div>
                                ),
                            },
                            { key: 'rating', header: 'Birimin Değerlendirmesi', width: '200px', render: s => <StatusBadge value={s.rating && SONUC_ADI[s.rating]} /> },
                            { key: 'control.sonTestSonucu', header: 'Son Test Sonucu', width: '160px', render: s => <StatusBadge value={s.control.sonTestSonucu && SONUC_ADI[s.control.sonTestSonucu]} /> },
                            { key: 'control.likelihood', header: 'Kontrol Olmasaydı', width: '160px', sortable: false, render: s => risk(s.control.likelihood, s.control.impact) },
                            { key: 'likelihood', header: 'Kalan Risk', width: '120px', sortable: false, render: s => risk(s.likelihood, s.impact) },
                            {
                                key: 'deficiencies', header: 'Eksiklik', width: '160px', sortable: false, render: s => (s.deficiencies[0] ? <KayitBaglantisi href={`/control/deficiencies/${s.deficiencies[0].id}`} ad={s.deficiencies[0].code} className="text-sm" />
                                    : d.status === 'ONAYLANDI' && s.rating !== 'ETKIN' ? <Button size="sm" variant="secondary" yetki="CONTROL:CREATE" onClick={() => setEksiklik(s)}>Eksiklik Aç</Button> : '-'),
                            },
                        ]}
                    />
                )}
                {sekme === 'history' && <HistoryTimeline logs={d.history} emptyMessage="Bu değerlendirmede henüz bir işlem yapılmamış." />}
            </div>
            {eksiklik && (
                <EksiklikFormPenceresi
                    altBaslik={`${eksiklik.control.code} ${eksiklik.control.title}`} controlId={eksiklik.controlId} ilk={{ description: eksiklik.justification ?? '' }}
                    bekliyor={bekliyor} onClose={() => setEksiklik(null)} onKaydet={eksiklikAc}
                />
            )}
        </div>
    );
}
