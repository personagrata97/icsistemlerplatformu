'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, CalendarPlus, ClipboardCheck, FileText, Gauge, GitBranch, Globe, History } from 'lucide-react';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import DegerlendirmePenceresi from '@/components/audit/evren/DegerlendirmePenceresi';
import EvrenPenceresi from '@/components/audit/evren/EvrenPenceresi';
import PuanDokumu from '@/components/audit/evren/PuanDokumu';
import Surecler from '@/components/audit/evren/Surecler';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, type EvrenDetayi, type EvrenIslemi } from '@/lib/evren';
import { formatDate, kimNeZaman } from '@/lib/format-utils';

const BASARILI: Record<EvrenIslemi, string> = { DEGERLENDIR: 'Risk değerlendirmesi kaydedildi.', DUZENLE: 'Birim güncellendi.', PASIFE_AL: 'Birim pasife alındı.', ETKINLESTIR: 'Birim etkinleştirildi.', SIL: 'Birim denetim evreninden silindi.' };
const ACIKLAMA: Partial<Record<EvrenIslemi, string>> = {
    PASIFE_AL: 'Birim denetim planına alınmaz ve yeni denetim açılamaz. Geçmiş denetimleri ve bulguları saklanır.',
    SIL: 'Birim, süreçleri, riskleri ve kontrolleriyle birlikte silinir.',
};
const yil = (tarih: string) => new Date(tarih).getFullYear();

export default function BirimSayfasi() {
    return <Suspense fallback={<LoadingState message="Birim yükleniyor..." />}><Birim /></Suspense>;
}

function Birim() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { yetkili } = useAuth();
    const { showToast } = useToast();
    const silindi = useRef(false);
    const [b, setB] = useState<EvrenDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [yeniDenetim, setYeniDenetim] = useState(false);
    const [sekme, setSekme] = useUrlTab(['genel', 'surecler', 'denetimler', 'gecmis'] as const, 'genel');

    const yukle = useCallback(async () => {
        try {
            setB(await evrenApi.birim(id));
        } catch (e) {
            setB(null);
            showToast(getUserErrorMessage(e, 'Birim okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(b?.name, b?.type);

    if (yukleniyor) return <LoadingState message="Birim yükleniyor..." />;
    if (!b) return <EmptyState icon={Globe} title="Birim bulunamadı" description="Kayıt silinmiş olabilir." />;

    return (
        <div className="space-y-6">
            <div className="kayit-karti space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            {b.seviye ? <StatusBadge type="risk" value={b.seviye} /> : <Badge variant="warning">Riski değerlendirilmedi</Badge>}
                            {b.zorunluDenetim && <Badge variant="info">Zorunlu denetim</Badge>}
                            {b.status === 'Pasif' && <StatusBadge value="Pasif" />}
                        </div>
                        <p className="text-xl font-bold text-slate-900">{b.name}</p>
                        {b.description && <p className="whitespace-pre-line text-sm text-slate-600">{b.description}</p>}
                        {b.status === 'Pasif' && b.durumGerekcesi && <p className="text-sm text-slate-600">Pasife alma gerekçesi: {b.durumGerekcesi}</p>}
                    </div>
                    <div className="ml-auto flex flex-wrap items-start justify-end gap-2 max-sm:w-full max-sm:[&>button]:w-full">
                        <AkisIslemleri<EvrenIslemi, EvrenDetayi>
                            kayit={b.name} surum={JSON.stringify([b.id, b.status, b.islemler])} oku={async () => b} basarili={BASARILI} silmeAciklamasi=""
                            uygula={(islem, not) => evrenApi.islem(id, islem, not).then(() => { silindi.current = islem === 'SIL'; })}
                            onDegisti={() => (silindi.current ? router.replace('/audit/universe') : yukle())} aciklama={islem => ACIKLAMA[islem] ?? null}
                            pencere={({ secilen, bekliyor, kapat, calistir }) => (secilen.islem === 'DEGERLENDIR'
                                ? <DegerlendirmePenceresi birim={b} bekliyor={bekliyor} onClose={kapat} onKaydet={d => calistir('DEGERLENDIR', () => evrenApi.degerlendir(id, d))} />
                                : <EvrenPenceresi birim={b} bekliyor={bekliyor} onClose={kapat} onKaydet={y => calistir('DUZENLE', () => evrenApi.guncelle(id, y))} />)}
                        />
                        {b.status === 'Aktif' && <Button yetki="AUDIT:CREATE" variant="secondary" leftIcon={<CalendarPlus size={16} />} onClick={() => setYeniDenetim(true)}>Yeni Denetim</Button>}
                    </div>
                </div>

                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                    tabs={[
                        { id: 'genel', label: 'Genel Bilgiler', icon: FileText },
                        { id: 'surecler', label: 'Süreçler ve Kontroller', icon: GitBranch, count: b.surecler.filter(s => s.aktif).length },
                        { id: 'denetimler', label: 'Denetimler ve Bulgular', icon: ClipboardCheck, count: b.denetimler.length + b.bulgular.length },
                        { id: 'gecmis', label: 'Geçmiş', icon: History },
                    ]}
                />

                {sekme === 'genel' && <Genel b={b} />}
                {sekme === 'surecler' && <Surecler birim={b} duzenlenebilir={b.status === 'Aktif' && yetkili('AUDIT:UNIVERSE_MANAGE')} onDegisti={yukle} />}
                {sekme === 'denetimler' && <Denetimler b={b} />}
                {sekme === 'gecmis' && <HistoryTimeline logs={b.history} emptyMessage="Bu birimde henüz bir işlem yapılmamış." />}
            </div>
            <CreateAuditModal isOpen={yeniDenetim} birimId={id} onClose={() => setYeniDenetim(false)} onSuccess={yukle} />
        </div>
    );
}

function Genel({ b }: { b: EvrenDetayi }) {
    return (
        <div className="space-y-6">
            <DetailMetaGrid columns={4} items={[
                { label: 'Tür', value: b.type },
                { label: 'Bulgu Kısaltması', value: b.code },
                { label: 'Son Denetim', value: b.sonDenetim ? <>{formatDate(b.sonDenetim.tarih)}{b.sonDenetim.sonuc && <StatusBadge size="sm" value={b.sonDenetim.sonuc} />}</> : 'Denetlenmedi' },
                { label: 'Sıradaki Denetim', value: b.siradakiDenetim ? yil(b.siradakiDenetim) : '-' },
                { label: 'Denetim Aralığı', value: b.aralik ? `${b.aralik} yılda bir${b.denetimAraligi ? '' : ' (risk seviyesine göre)'}` : 'Risk seviyesiyle belirlenecek' },
                { label: 'Denetim Süresi', value: b.tahminiGun ? `${b.tahminiGun} iş günü` : '-' },
                { label: 'Zorunlu Denetim', value: b.zorunluDenetim ? b.zorunluDayanak || 'Evet' : 'Hayır' },
                { label: 'Son Değerlendirme', value: b.degerlendirildi ? <>{kimNeZaman(b.degerlendiren, b.degerlendirildi)}{b.degerlendirmeBekliyor && <Badge size="sm" variant="warning">Yenilenmesi gerekiyor</Badge>}</> : 'Yapılmadı' },
            ]} />
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
                <SectionCard title="Risk Puanı" icon={<Gauge size={16} />} compact>
                    {b.hesap ? (
                        <div className="space-y-5">
                            <PuanDokumu hesap={b.hesap} elleSeviye={b.elleSeviye} />
                            <MetinBolumu baslik="Seviyenin Elle Seçilme Gerekçesi">{b.elleGerekce}</MetinBolumu>
                            <MetinBolumu baslik="Değerlendirme Notu">{b.degerlendirmeNotu}</MetinBolumu>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <EmptyState variant="minimal" icon={Gauge} title="Puan hesaplanamıyor" description="Riski Değerlendir düğmesiyle beş ölçütü seçin." />
                            <MetinBolumu baslik={`Risk Seviyesi: ${b.elleSeviye}`}>{b.elleGerekce}</MetinBolumu>
                        </div>
                    )}
                </SectionCard>
                <SectionCard title="Denetim Planındaki Yeri" icon={<CalendarPlus size={16} />} compact>
                    {b.planlar.length ? (
                        <ul className="divide-y divide-slate-100">
                            {b.planlar.map(p => (
                                <li key={p.id} className="space-y-1.5 py-3 text-sm first:pt-0 last:pb-0">
                                    <KayitBaglantisi href={`/audit/plan/${p.plan.id}`} ad={p.title} />
                                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">{[p.plan.title, p.startDate && p.endDate ? `${formatDate(p.startDate)} - ${formatDate(p.endDate)}` : p.year].join(' · ')}<StatusBadge size="sm" value={p.plan.status} /></p>
                                </li>
                            ))}
                        </ul>
                    ) : <EmptyState variant="minimal" icon={CalendarPlus} title="Bu yıl ve sonrası için planda denetim yok" />}
                </SectionCard>
            </div>
        </div>
    );
}

function Denetimler({ b }: { b: EvrenDetayi }) {
    const router = useRouter();
    const denetim = (id: string) => router.push(`/audit/audits/${id}`), bulgu = (id: string) => router.push(`/audit/findings/${id}`);
    return (
        <div className="space-y-6">
            <SectionCard title="Denetimler" icon={<ClipboardCheck size={16} />} compact noPadding>
                <DataTable<EvrenDetayi['denetimler'][number]>
                    data={b.denetimler} rowKey="id" onRowClick={d => denetim(d.id)} paginated itemsPerPage={10} itemUnit="denetim"
                    columns={[
                        { key: 'auditCode', header: 'Denetim No', type: 'code', width: '150px' },
                        { key: 'title', header: 'Denetim', grow: true, align: 'left', render: d => <div className="min-w-0"><div className="cell-title">{d.title}</div><div className="mt-0.5 text-xs font-normal text-slate-500">{d.type}</div></div> },
                        { key: 'plannedStartDate', header: 'Planlanan Başlangıç', type: 'date', width: '150px' },
                        { key: 'actualEndDate', header: 'Bitiş', type: 'date', width: '130px' },
                        { key: 'opinion', header: 'Sonuç', width: '150px', render: d => d.opinion && <StatusBadge value={d.opinion} /> },
                        { key: 'status', header: 'Durum', type: 'status', width: '160px' },
                        { key: 'actions', render: d => <TableActions items={[{ islem: 'incele', onClick: () => denetim(d.id) }]} /> },
                    ]}
                    emptyIcon={ClipboardCheck} emptyTitle="Bu birimde denetim yok" className="border-0 rounded-none shadow-none"
                />
            </SectionCard>
            <SectionCard title="Bulgular" icon={<AlertCircle size={16} />} compact noPadding>
                <DataTable<EvrenDetayi['bulgular'][number]>
                    data={b.bulgular} rowKey="id" onRowClick={f => bulgu(f.id)} paginated itemsPerPage={10} itemUnit="bulgu"
                    columns={[
                        { key: 'code', header: 'Bulgu No', type: 'code', width: '150px' },
                        { key: 'title', header: 'Bulgu', grow: true, align: 'left', render: f => <div className="min-w-0"><div className="cell-title">{f.title}</div>{f.audit?.auditCode && <div className="mt-0.5 text-xs font-normal text-slate-500">{f.audit.auditCode}</div>}</div> },
                        { key: 'risk', header: 'Risk Seviyesi', type: 'risk', width: '130px' },
                        { key: 'dueDate', header: 'Termin', type: 'date', width: '130px' },
                        { key: 'status', header: 'Durum', type: 'status', width: '180px' },
                        { key: 'actions', render: f => <TableActions items={[{ islem: 'incele', onClick: () => bulgu(f.id) }]} /> },
                    ]}
                    emptyIcon={AlertCircle} emptyTitle="Bu birimde bulgu yok" className="border-0 rounded-none shadow-none"
                />
            </SectionCard>
        </div>
    );
}
