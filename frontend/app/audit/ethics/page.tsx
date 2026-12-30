'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Gavel, Inbox, List, PieChart, Search, ShieldAlert } from 'lucide-react';
import YeniBildirimPenceresi from '@/components/audit/ethics/YeniBildirimPenceresi';
import DagilimListesi from '@/components/shared/DagilimListesi';
import KalanSure from '@/components/shared/KalanSure';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import useUrlTab from '@/hooks/useUrlTab';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ELLE_KAYIT_KAYNAKLARI, ETIK_DURUMU, ETIK_SURESI, etikApi, type EtikListesi, type EtikSatiri } from '@/lib/etik-api';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDate } from '@/lib/format-utils';
import { useSecenekler } from '@/lib/listeler-api';

const YUKLENIYOR = <LoadingState message="Etik bildirimler yükleniyor..." />;

export default function EtikBildirimlerSayfasi() {
    return <Suspense fallback={YUKLENIYOR}><Yonlendir /></Suspense>;
}

/** Eski bağlantılar bildirimi liste adresinde açıyordu. */
function Yonlendir() {
    const router = useRouter();
    const id = useSearchParams().get('id');
    useEffect(() => { if (id) router.replace(`/audit/ethics/${encodeURIComponent(id)}`); }, [id, router]);
    return id ? YUKLENIYOR : <EtikBildirimler />;
}

function EtikBildirimler() {
    const router = useRouter();
    const adres = useSearchParams();
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const tumunuGorur = yetkili('ETHICS:VIEW_ALL');
    const konular = useSecenekler('ETIK_KONU');
    const [yeni, setYeni] = useState(false);
    const [inceleyenler, setInceleyenler] = useState<EtikListesi['inceleyenler']>([]);
    const [sekme, setSekme] = useUrlTab(['list', 'distribution'] as const, 'list');
    const acilis = (ad: string) => adres.get(ad)?.split(',');
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await etikApi.liste({
                ...i, durum: suzgec.durum.join(','), oncelik: suzgec.oncelik.join(','), konu: suzgec.konu.join(','), kaynak: suzgec.gelisYolu.join(','), sure: suzgec.incelemeSuresi.join(','), inceleyen: suzgec.inceleyen.join(','),
            });
            setInceleyenler(veri.inceleyenler);
            return veri;
        },
        {
            ara: ['kayitNo', 'konu'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Etik bildirimler okunamadı.',
            suzgec: {
                durum: { secenekler: secenekler(Object.values(ETIK_DURUMU)), acilis: acilis('durum') }, incelemeSuresi: { secenekler: secenekler(ETIK_SURESI), acilis: acilis('sure') }, oncelik: { secenekler: secenekler(RISK_DUZEYLERI) },
                konu: { secenekler: konular.map(k => ({ value: k.ad, label: k.ad })) }, gelisYolu: { secenekler: secenekler(['Etik Hat', ...ELLE_KAYIT_KAYNAKLARI]) }, inceleyen: { secenekler: inceleyenler.map(k => ({ value: k.id, label: k.displayName })) },
            },
        },
    );
    const { veri } = liste, ozet = veri?.ozet;
    const kart = (alan: 'durum' | 'incelemeSuresi', secim: string[]) => { const { active, onClick } = liste.kart(alan, secim); return { active, onClick: () => { onClick(); setSekme('list'); } }; };
    const ac = (b: EtikSatiri) => router.push(`/audit/ethics/${b.id}`);
    const aktar = async () => {
        try {
            const { items } = await liste.tumunuOku();
            exportRecordsToExcel(items.map(b => ({
                'Kayıt No': b.recordNo, 'Konu': b.type, 'Geliş Yolu': b.source, 'Geliş Tarihi': formatDate(b.gelis), 'Öncelik': b.priority, 'Durum': b.status, 'İnceleyen': b.assignee?.displayName ?? '', 'İnceleme Son Günü': b.sure ? formatDate(b.sure.sonGun) : '',
                'Kapanış Tarihi': b.closedAt ? formatDate(b.closedAt) : '', 'Sonuç': b.closedAt ? b.investigationOutcome ?? '' : '',
            })), 'Etik Bildirimler');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="İnceleyecek Kişi Bekleyen" value={ozet?.yeni ?? '-'} icon={Inbox} tone="warning" {...kart('durum', [ETIK_DURUMU.YENI])} />
                <StatCard title="İncelenen" value={ozet?.incelemede ?? '-'} icon={Search} infoTooltip="İnceleyen kişiye verilmiş, sonucu henüz onaya sunulmamış bildirimler" {...kart('durum', [ETIK_DURUMU.BEYANDA, ETIK_DURUMU.INCELENIYOR])} />
                <StatCard title="Sonuç Onayında" value={ozet?.onayda ?? '-'} icon={Gavel} tone="warning" {...kart('durum', [ETIK_DURUMU.ONAYDA])} />
                <StatCard title="Süresi Geçen" value={ozet?.geciken ?? '-'} icon={AlertTriangle} tone="danger" {...kart('incelemeSuresi', ['GECIKTI'])} />
            </div>

            {tumunuGorur && <SegmentedTabs activeTab={sekme} onChange={s => setSekme(s as typeof sekme)} tabs={[{ id: 'list', label: 'Liste', icon: List }, { id: 'distribution', label: 'Dağılım', icon: PieChart }]} />}

            {tumunuGorur && sekme === 'distribution' ? (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
                    <SectionCard title="Konulara Göre" icon={<ShieldAlert size={16} />}><DagilimListesi satirlar={veri?.dagilim.konular ?? []} bos="Bildirim yok" /></SectionCard>
                    <SectionCard title="Kapatılanların Sonuçları" icon={<CheckCircle2 size={16} />}><DagilimListesi satirlar={veri?.dagilim.sonuclar ?? []} bos="Kapatılmış bildirim yok" /></SectionCard>
                </div>
            ) : (
                <>
                    <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Bildirim" addYetki={['ETHICS:VIEW_ALL', 'ETHICS:INVESTIGATE']} onAddClick={() => setYeni(true)} showExportButton onExportClick={aktar} />
                    <DataTable<EtikSatiri>
                        data={veri?.items ?? []} rowKey="id" onRowClick={ac}
                        columns={[
                            { key: 'recordNo', header: 'Kayıt No', width: '160px', sortable: true, render: b => <CodeBadge code={b.recordNo ?? ''} /> },
                            {
                                key: 'type', header: 'Konu', grow: true, align: 'left', sortable: true, render: b => (
                                    <div>
                                        <div className="line-clamp-1 text-sm font-semibold text-slate-900">{b.type}</div>
                                        <div className="mt-0.5 text-xs font-normal text-slate-500">{[b.source, b.closedAt && b.investigationOutcome].filter(Boolean).join(' · ')}</div>
                                    </div>
                                ),
                            },
                            { key: 'created_at', header: 'Geliş Tarihi', width: '130px', sortable: true, render: b => <span className="cell-date">{formatDate(b.gelis)}</span> },
                            { key: 'slaDeadline', header: 'İnceleme Süresi', width: '150px', sortable: true, render: b => <KalanSure sure={b.sure} birim="gün" bitis={b.closedAt} bitisAdi="Kapatıldı" /> },
                            { key: 'assignee', header: 'İnceleyen', width: '170px', align: 'left', render: b => <span className="whitespace-nowrap text-sm text-slate-700">{b.assignee?.displayName ?? 'Seçilmedi'}</span> },
                            { key: 'priority', header: 'Öncelik', width: '110px', sortable: true, render: b => <StatusBadge type="risk" value={b.priority} /> },
                            { key: 'status', header: 'Durum', width: '160px', sortable: true, render: b => <StatusBadge value={b.status} /> },
                            { key: 'actions', render: b => <TableActions items={[{ islem: 'incele', onClick: () => ac(b) }]} /> },
                        ]}
                        emptyIcon={Inbox} emptyTitle="Bildirim yok" emptyDescription={tumunuGorur ? 'Etik Hat sayfasından, e-postayla gelen ve elle kaydedilen bildirimler burada listelenir.' : 'İncelemesi size verilen bildirimler burada listelenir.'}
                        {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="bildirim"
                    />
                </>
            )}
            {yeni && <YeniBildirimPenceresi onClose={() => setYeni(false)} onKaydedildi={liste.yenile} />}
        </div>
    );
}
