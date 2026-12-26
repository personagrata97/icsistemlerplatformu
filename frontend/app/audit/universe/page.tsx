'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Building2, CalendarClock, ClipboardCheck, Gauge, Globe, Grid3X3, Layers, SearchX } from 'lucide-react';
import DegerlendirmePenceresi from '@/components/audit/evren/DegerlendirmePenceresi';
import EvreneEklePenceresi from '@/components/audit/evren/EvreneEklePenceresi';
import EvrenHaritasi from '@/components/audit/evren/EvrenHaritasi';
import { TestSonuclari } from '@/components/audit/evren/Surecler';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import useUrlTab from '@/hooks/useUrlTab';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ETKINLIKLER, evrenApi, SEVIYELER, surecRiski, type Degerlendirme, type Evren, type EvrenBirimi, type KontrolSatiri } from '@/lib/evren';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDate } from '@/lib/format-utils';

const DENETIM_SIRASI: Record<string, string> = { GELEN: 'Sırası gelenler', HIC: 'Hiç denetlenmeyenler', GELMEYEN: 'Sırası gelmeyenler' };
const DEGERLENDIRME: Record<string, string> = { BEKLEYEN: 'Değerlendirme bekleyenler', GUNCEL: 'Değerlendirmesi güncel olanlar' };
const buYil = new Date().getFullYear();
const yili = (tarih: string) => new Date(tarih).getFullYear();
const siraDurumu = (b: EvrenBirimi) => (!b.sonDenetim ? 'HIC' : b.siradakiDenetim && yili(b.siradakiDenetim) <= buYil ? 'GELEN' : 'GELMEYEN');

export default function DenetimEvreniSayfasi() {
    return <Suspense fallback={<LoadingState message="Denetim evreni yükleniyor..." />}><DenetimEvreni /></Suspense>;
}

function DenetimEvreni() {
    const { showToast } = useToast();
    const [gorunum, setGorunum] = useUrlTab(['birimler', 'harita', 'kontroller'] as const, 'birimler');
    const [evren, setEvren] = useState<Evren | null>(null);
    const yukle = useCallback(() => evrenApi.liste().then(setEvren).catch(e => showToast(getUserErrorMessage(e, 'Denetim evreni okunamadı.'), 'error')), [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    if (!evren) return <LoadingState message="Denetim evreni yükleniyor..." />;

    return (
        <div className="space-y-6">
            <SegmentedTabs
                activeTab={gorunum} onChange={g => setGorunum(g as typeof gorunum)}
                tabs={[{ id: 'birimler', label: 'Birimler', icon: Building2 }, { id: 'harita', label: 'Risk Haritası', icon: Grid3X3 }, { id: 'kontroller', label: 'Kontroller', icon: Layers }]}
            />
            {gorunum === 'birimler' && <Birimler evren={evren} yukle={yukle} />}
            {gorunum === 'harita' && <EvrenHaritasi evren={evren} />}
            {gorunum === 'kontroller' && <Kontroller />}
        </div>
    );
}

function Birimler({ evren, yukle }: { evren: Evren; yukle: () => Promise<void> }) {
    const router = useRouter();
    const { showToast } = useToast();
    const [ekleniyor, setEkleniyor] = useState(false);
    const [degerlendirilen, setDegerlendirilen] = useState<EvrenBirimi | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const liste = useListe(evren.birimler, {
        ara: { birim: b => b.name, birimTuru: b => b.type }, yenile: yukle,
        suzgec: {
            riskSeviyesi: { deger: b => b.seviye, secenekler: secenekler([...SEVIYELER]) }, takvim: { deger: siraDurumu, secenekler: secenekler(DENETIM_SIRASI) },
            degerlendirme: { deger: b => (b.degerlendirmeBekliyor ? 'BEKLEYEN' : 'GUNCEL'), secenekler: secenekler(DEGERLENDIRME) }, birimTuru: { deger: b => b.type },
            zorunluDenetim: { deger: b => (b.zorunluDenetim ? 'Evet' : 'Hayır') }, durum: { deger: b => b.status, secenekler: secenekler(['Aktif', 'Pasif']), acilis: ['Aktif'] },
        },
    });
    const ac = (b: EvrenBirimi) => router.push(`/audit/universe/${b.id}`);
    const kart = (alan: 'riskSeviyesi' | 'takvim' | 'degerlendirme', secim: string[]) => ({ value: liste.say(alan, secim), ...liste.kart(alan, secim) });

    const degerlendir = async (d: Degerlendirme) => {
        setBekliyor(true);
        try {
            const { seviye } = await evrenApi.degerlendir(degerlendirilen!.id, d);
            showToast(`${degerlendirilen!.name} değerlendirildi. Risk seviyesi: ${seviye}.`, 'success');
            setDegerlendirilen(null);
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Değerlendirme kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const aktar = () => exportRecordsToExcel(liste.satirlar.map(b => ({
        'Birim': b.name, 'Tür': b.type, 'Risk Seviyesi': b.seviye ?? 'Değerlendirilmedi', 'Risk Puanı': b.puan ?? '', 'Kontrol Etkinliği': b.kontrolEtkinligi ?? '', 'Açık Bulgu': b.acikBulguSayisi,
        'Son Denetim': formatDate(b.sonDenetim?.tarih), 'Son Denetim No': b.sonDenetim?.no ?? '', 'Son Denetim Sonucu': b.sonDenetim?.sonuc ?? '', 'Denetim Aralığı (yıl)': b.aralik ?? '', 'Sıradaki Denetim': b.siradakiDenetim ? yili(b.siradakiDenetim) : '',
        'Zorunlu Denetim': b.zorunluDenetim ? 'Evet' : 'Hayır', 'Değerlendirme Tarihi': formatDate(b.degerlendirildi), 'Değerlendiren': b.degerlendiren ?? '', 'Durum': b.status,
    })), 'Denetim Evreni', 'Denetim Evreni');

    return (
        <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Yüksek ve Kritik Riskli" icon={AlertTriangle} tone="danger" {...kart('riskSeviyesi', ['Kritik', 'Yüksek'])} />
                <StatCard title="Denetim Sırası Gelen" icon={CalendarClock} tone="warning" infoTooltip={`Sıradaki denetimi ${buYil} yılına ya da daha öncesine düşen birimler`} {...kart('takvim', ['GELEN'])} />
                <StatCard title="Hiç Denetlenmeyen" icon={SearchX} tone="warning" {...kart('takvim', ['HIC'])} />
                <StatCard title="Değerlendirme Bekleyen" icon={Gauge} tone="warning" infoTooltip="Riski hiç değerlendirilmemiş ya da değerlendirmesinin süresi dolmuş birimler" {...kart('degerlendirme', ['BEKLEYEN'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk} showExportButton onExportClick={aktar} showAddButton addButtonText="Evrene Ekle" addYetki="AUDIT:UNIVERSE_MANAGE" onAddClick={() => setEkleniyor(true)}
            />

            <DataTable<EvrenBirimi>
                data={liste.satirlar} rowKey="id" onRowClick={ac} paginated itemsPerPage={15} itemUnit="birim"
                columns={[
                    {
                        key: 'name', header: 'Birim', grow: true, align: 'left', sortable: true, render: b => (
                            <div className="min-w-0">
                                <div className="cell-title">{b.name}</div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-slate-500">{b.type}{b.zorunluDenetim && <Badge size="sm" variant="info">Zorunlu denetim</Badge>}{b.status === 'Pasif' && <Badge size="sm">Pasif</Badge>}</div>
                            </div>
                        ),
                    },
                    {
                        key: 'puan', header: 'Risk Seviyesi', width: '150px', sortable: true, sortValue: b => (b.seviye ? (4 - SEVIYELER.indexOf(b.seviye)) * 1000 + (b.puan ?? 0) : 0), render: b => (b.seviye ? (
                            <div className="space-y-1">
                                <StatusBadge type="risk" value={b.seviye} />
                                {b.puan !== null && <div className="text-xs tabular-nums text-slate-500">{b.puan} puan</div>}
                            </div>
                        ) : <span className="text-sm text-slate-400">Değerlendirilmedi</span>),
                    },
                    { key: 'kontrolEtkinligi', header: 'Kontrol Etkinliği', width: '140px', sortable: true, sortValue: b => ETKINLIKLER.indexOf(b.kontrolEtkinligi!) + 1 },
                    { key: 'acikBulguSayisi', header: 'Açık Bulgu', type: 'number', width: '110px', sortable: true },
                    {
                        key: 'sonDenetim', header: 'Son Denetim', width: '150px', sortable: true, sortValue: b => b.sonDenetim?.tarih, render: b => (b.sonDenetim ? (
                            <div className="text-sm text-slate-600">{formatDate(b.sonDenetim.tarih)}{b.sonDenetim.sonuc && <div className="mt-1"><StatusBadge size="sm" value={b.sonDenetim.sonuc} /></div>}</div>
                        ) : <span className="text-sm text-slate-400">Denetlenmedi</span>),
                    },
                    {
                        key: 'siradakiDenetim', header: 'Sıradaki Denetim', width: '140px', sortable: true, render: b => b.siradakiDenetim && (
                            <span className={yili(b.siradakiDenetim) <= buYil ? 'text-sm font-semibold text-orange-700' : 'text-sm text-slate-600'}>{yili(b.siradakiDenetim)}</span>
                        ),
                    },
                    { key: 'actions', render: b => <TableActions items={[{ islem: 'incele', onClick: () => ac(b) }, { islem: 'degerlendir', yetki: 'AUDIT:UNIVERSE_MANAGE', hidden: b.status !== 'Aktif', onClick: () => setDegerlendirilen(b) }]} /> },
                ]}
                emptyIcon={Globe} emptyTitle="Denetim evreninde birim yok" emptyDescription="Denetlenecek birimleri “Evrene Ekle” düğmesiyle organizasyondan seçin." {...liste.tablo}
            />

            {ekleniyor && <EvreneEklePenceresi onClose={() => setEkleniyor(false)} onEklendi={yukle} />}
            {degerlendirilen && <DegerlendirmePenceresi birim={degerlendirilen} bekliyor={bekliyor} onClose={() => setDegerlendirilen(null)} onKaydet={degerlendir} />}
        </>
    );
}

function Kontroller() {
    const router = useRouter();
    const { showToast } = useToast();
    const [kontroller, setKontroller] = useState<KontrolSatiri[] | null>(null);
    const yukle = useCallback(() => evrenApi.kontroller().then(setKontroller).catch(e => { setKontroller([]); showToast(getUserErrorMessage(e, 'Kontroller okunamadı.'), 'error'); }), [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const liste = useListe(kontroller ?? [], {
        ara: { kontrol: k => k.name, risk: k => k.risk.name, surec: k => k.surec, birim: k => k.birim.name }, yenile: yukle,
        suzgec: { birim: { deger: k => k.birim.name }, surec: { deger: k => k.surec }, kontrolTuru: { deger: k => k.type }, siklik: { deger: k => k.frequency } },
    });
    const ac = (k: KontrolSatiri) => router.push(`/audit/universe/${k.birim.id}?tab=surecler`);
    return (
        <>
            <PageToolbar cubuk={liste.cubuk} />
            <DataTable<KontrolSatiri>
                data={liste.satirlar} loading={!kontroller} rowKey="id" onRowClick={ac} paginated itemsPerPage={15} itemUnit="kontrol"
                columns={[
                    {
                        key: 'name', header: 'Kontrol', grow: true, align: 'left', sortable: true, render: k => (
                            <div className="min-w-0">
                                <div className="cell-title">{k.name}</div>
                                <div className="mt-0.5 text-xs font-normal text-slate-500">{[k.type, k.frequency].filter(Boolean).join(' · ')}</div>
                            </div>
                        ),
                    },
                    { key: 'birim.name', header: 'Birim', width: '220px', align: 'left', sortable: true, render: k => <div className="text-sm text-slate-700">{k.birim.name}<div className="text-xs text-slate-500">{k.surec}</div></div> },
                    { key: 'risk.name', header: 'Karşıladığı Risk', width: '240px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.risk.name}</span> },
                    { key: 'seviye', header: 'Risk Seviyesi', type: 'risk', width: '130px', sortable: true, sortValue: k => (k.risk.olasilik ?? 0) * (k.risk.etki ?? 0), render: k => <StatusBadge type="risk" value={surecRiski(k.risk)} /> },
                    { key: 'sonTest', header: 'Son Test', width: '230px', align: 'left', sortable: false, render: k => <TestSonuclari kontrol={k} /> },
                    { key: 'actions', render: k => <TableActions items={[{ islem: 'incele', onClick: () => ac(k) }]} /> },
                ]}
                emptyIcon={ClipboardCheck} emptyTitle="Kontrol yok" emptyDescription="Kontroller, birim sayfasındaki Süreçler ve Kontroller sekmesinden eklenir." {...liste.tablo}
            />
        </>
    );
}
