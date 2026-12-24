'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, FileText, History, ListChecks } from 'lucide-react';
import UyariIslemleri from '@/components/risk/UyariIslemleri';
import AksiyonPenceresi from '@/components/shared/aksiyon/AksiyonPenceresi';
import AksiyonTermini from '@/components/shared/aksiyon/AksiyonTermini';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import Alert from '@/components/ui/Alert';
import { BackButton } from '@/components/ui/BackButton';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useToast } from '@/components/Toast';
import useUrlTab from '@/hooks/useUrlTab';
import { AKSIYON_DURUMU } from '@/lib/aksiyon';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { GORUS_ADI, type Gorus } from '@/lib/portal-api';
import { riskApi } from '@/lib/risk-api';
import { gostergeDegeri, UYARI_ADIMLARI, UYARI_DURUMU, type RiskUyarisiDetayi } from '@/lib/risk-uyari';
import { RISK_AKSIYON_KURALLARI, uyariKaydi } from '@/lib/risk-uyari-kurallari';

const BASLIK = <PageHeader title="Uyarı Detayı" subtitle="Limit aşımı, birimin yanıtı, aksiyonlar ve geçmiş" />;

export default function RiskAlertDetailPage() {
    const { id } = useParams<{ id: string }>();
    const { showToast } = useToast();
    const [uyari, setUyari] = useState<RiskUyarisiDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'actions', 'history'] as const, 'details');
    const [aksiyonId, setAksiyonId] = useState<string | null>(null);

    const yukle = useCallback(async () => {
        try {
            setUyari(await riskApi.getAlert(id));
        } catch (e) {
            setUyari(null);
            showToast(getUserErrorMessage(e, 'Risk uyarısı okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const geri = <BackButton href="/risk/alerts" label="Uyarılara Dön" />;
    if (yukleniyor) return <div className="space-y-6">{BASLIK}<LoadingState message="Uyarı yükleniyor..." /></div>;
    if (!uyari) return <div className="space-y-6">{BASLIK}<EmptyState icon={AlertCircle} title="Uyarı bulunamadı" description="Kayıt kaldırılmış olabilir." />{geri}</div>;

    const secili = uyari.aksiyonlar.find(a => a.id === aksiyonId);
    const deger = (d: string) => gostergeDegeri(d, uyari.kpi.birim);
    const kapandi = uyari.durum === 'CLOSED';

    return (
        <div className="space-y-6">
            {BASLIK}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
                <WorkflowStepper variant="line" steps={Object.values(UYARI_DURUMU)} currentIndex={UYARI_ADIMLARI.indexOf(uyari.durum)} />

                <div className="flex flex-wrap justify-between items-start gap-4 pt-5 border-t border-slate-100">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            {geri}
                            <StatusBadge value={uyari.risk_seviyesi} type="risk" />
                            <StatusBadge value={UYARI_DURUMU[uyari.durum] ?? uyari.durum} />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900">{uyari.kpi.aciklama} limit aşımı</h2>
                        {uyari.mesaj && <p className="text-sm text-slate-600">{uyari.mesaj}</p>}
                    </div>
                    <UyariIslemleri uyari={uyari} onDegisti={yukle} />
                </div>

                {uyari.normaleDonme && !kapandi && (
                    <Alert variant="success" title={`Gösterge ${formatDate(uyari.normaleDonme)} tarihinde limitin içine döndü.`} description="Bekleyen aksiyon yoksa uyarı kapatılabilir." />
                )}

                <SegmentedTabs
                    tabs={[
                        { id: 'details', label: 'Detaylar', icon: FileText },
                        { id: 'actions', label: 'Aksiyonlar', icon: ListChecks, count: uyari.aksiyonlar.length },
                        { id: 'history', label: 'Geçmiş', icon: History },
                    ]}
                    activeTab={sekme}
                    onChange={s => setSekme(s as typeof sekme)}
                />

                {sekme === 'details' && (
                    <div className="space-y-6">
                        <DetailMetaGrid
                            columns={4}
                            items={[
                                { label: 'Son Ölçüm', value: deger(uyari.gerceklesen_deger) },
                                { label: 'Aşılan Limit', value: deger(uyari.esik_deger) },
                                { label: 'Ölçüm Tarihi', value: formatDate(uyari.sonOlcumTarihi) },
                                { label: 'Oluşma Tarihi', value: formatDate(uyari.tarih) },
                                { label: 'Birim', value: uyari.birimId ?? 'Atanmadı' },
                                { label: 'Sorumlu', value: uyari.atanan?.displayName ?? '-' },
                                { label: 'Atanma Tarihi', value: uyari.atanmaTarihi ? formatDate(uyari.atanmaTarihi) : '-' },
                            ]}
                        />
                        {uyari.iadeGerekcesi && <Metin baslik="Yanıtın İade Gerekçesi">{uyari.iadeGerekcesi}</Metin>}
                        {uyari.birimYaniti && (
                            <Metin baslik="Birimin Yanıtı" alt={[GORUS_ADI[uyari.birimYaniti as Gorus] ?? uyari.birimYaniti, uyari.yanitTarihi && formatDate(uyari.yanitTarihi)].filter(Boolean).join(' · ')}>
                                {uyari.yanitGerekcesi}
                            </Metin>
                        )}
                        {kapandi && (
                            <Metin baslik="Kapatma Gerekçesi" alt={[uyari.kapatan?.displayName, uyari.kapanisTarihi && formatDate(uyari.kapanisTarihi)].filter(Boolean).join(' · ')}>
                                {uyari.kapanisGerekcesi}
                            </Metin>
                        )}
                    </div>
                )}
                {sekme === 'actions' && (
                    <DataTable
                        data={uyari.aksiyonlar}
                        rowKey="id"
                        onRowClick={a => setAksiyonId(a.id)}
                        columns={[
                            {
                                key: 'aksiyonTanimi', header: 'Aksiyon', grow: true, align: 'left', render: a => (
                                    <div>
                                        <div className="text-sm font-semibold text-slate-900 line-clamp-2">{a.aksiyonTanimi}</div>
                                        <div className="text-xs text-slate-500 mt-0.5">Ekleyen: {a.olusturan.displayName}</div>
                                    </div>
                                ),
                            },
                            { key: 'sorumlu', header: 'Sorumlu', width: '180px', render: a => a.sorumlu ?? '-' },
                            { key: 'terminTarihi', header: 'Termin', width: '140px', render: a => <AksiyonTermini aksiyon={a} /> },
                            { key: 'durum', header: 'Durum', width: '160px', render: a => <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                            { key: 'actions', header: 'İşlemler', width: '100px', align: 'center', render: a => <TableActions items={[{ islem: 'incele', onClick: () => setAksiyonId(a.id) }]} /> },
                        ]}
                        emptyIcon={CheckCircle2}
                        emptyTitle="Aksiyon yok"
                        emptyDescription="Birim uyarıyı yanıtladıktan sonra aksiyon eklenebilir."
                    />
                )}
                {sekme === 'history' && <HistoryTimeline logs={uyari.history} emptyMessage="Bu uyarıda henüz bir işlem yapılmamış." />}
            </div>

            {secili && (
                <AksiyonPenceresi
                    key={secili.id} aksiyon={secili} kayit={{ ...uyariKaydi(uyari), adres: undefined }} kurallar={RISK_AKSIYON_KURALLARI}
                    onClose={() => setAksiyonId(null)} onDegisti={yukle}
                />
            )}
        </div>
    );
}

function Metin({ baslik, alt, children }: { baslik: string; alt?: string; children: React.ReactNode }) {
    return (
        <section className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800">{baslik}</h3>
            {alt && <p className="text-xs text-slate-500">{alt}</p>}
            <p className="text-sm text-slate-700 whitespace-pre-line">{children}</p>
        </section>
    );
}
