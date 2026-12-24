'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Bell, Calculator, FileUp, Gauge, HelpCircle } from 'lucide-react';
import GostergeDetayi from '@/components/risk/GostergeDetayi';
import LimitPenceresi from '@/components/risk/LimitPenceresi';
import VeriYuklemePenceresi from '@/components/risk/VeriYuklemePenceresi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import type { Gosterge, Seviye, VeriDurumu } from '@/lib/risk-gosterge';
import { gostergeDegeri } from '@/lib/risk-uyari';

const VERISIZ = 'VERI_YOK';
const SEVIYELER = [{ value: 'RED', label: 'Kritik' }, { value: 'YELLOW', label: 'Erken Uyarı' }, { value: 'GREEN', label: 'Limit İçinde' }, { value: VERISIZ, label: 'Hesaplanamadı' }];
const AGIRLIK: Record<string, number> = { RED: 0, YELLOW: 1, [VERISIZ]: 2, GREEN: 3 };
const seviyesi = (g: Gosterge) => g.seviye ?? VERISIZ;
const HAFTA = 7 * 86400000;

/** Göstergelerin dayandığı veride eksik ya da eskimiş olanlar */
function veriEksikleri(d: VeriDurumu): string[] {
    return [
        !d.sozlesmeSayisi && 'Sözleşme portföyü yüklenmemiş.',
        !d.pozisyonTarihi ? 'Günlük likidite pozisyonu girilmemiş.' : Date.now() - new Date(d.pozisyonTarihi).getTime() > HAFTA + 86400000 && `Son likidite pozisyonu ${formatDate(d.pozisyonTarihi)} tarihli.`,
        !d.bilancoDonemi && 'Bilanço girilmemiş.',
    ].filter(Boolean) as string[];
}

function Limit({ g, seviye }: { g: Gosterge; seviye: Seviye }) {
    const l = g.limitler.filter(x => x.seviye === seviye);
    if (!l.length) return <span className="text-slate-400">-</span>;
    return <div className="text-sm tabular-nums text-slate-600">{l.map(x => <div key={x.id}>{x.karsilastirma === 'LT' ? '<' : '>'} {gostergeDegeri(x.esik_deger, g.birim)}</div>)}</div>;
}

export default function RiskPanosu() {
    const router = useRouter();
    const secili = useSearchParams().get('gosterge');
    const { showToast } = useToast();
    const [yukleniyor, setYukleniyor] = useState(true);
    const [tarih, setTarih] = useState<string | null>(null);
    const [gostergeler, setGostergeler] = useState<Gosterge[]>([]);
    const [acikUyari, setAcikUyari] = useState<number | null>(null);
    const [durum, setDurum] = useState<VeriDurumu | null>(null);
    const [arama, setArama] = useState('');
    const [seviye, setSeviye] = useState<string[]>([]);
    const [alan, setAlan] = useState<string[]>([]);
    const [hesaplaniyor, setHesaplaniyor] = useState(false);
    const [yuklemeAcik, setYuklemeAcik] = useState(false);
    const [limiti, setLimiti] = useState<Gosterge | null>(null);

    const oku = useCallback(async () => {
        try {
            const [liste, uyarilar, veri] = await Promise.all([riskApi.getIndicators(), riskApi.getAlerts({ page: 1, pageSize: 1 }), riskApi.getDataStatus()]);
            setTarih(liste.tarih);
            setGostergeler(liste.gostergeler);
            setAcikUyari(Object.values(uyarilar.ozet).reduce((t, n) => t + n, 0));
            setDurum(veri);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Risk göstergeleri okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const hesapla = async () => {
        setHesaplaniyor(true);
        try {
            await riskApi.calculate();
            await oku();
            showToast('Göstergeler yeniden hesaplandı.', 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Göstergeler hesaplanamadı.'), 'error');
        } finally {
            setHesaplaniyor(false);
        }
    };

    const ac = (kod: string | null) => router.replace(kod ? `/risk?gosterge=${kod}` : '/risk', { scroll: false });
    const kapat = useCallback(() => router.replace('/risk', { scroll: false }), [router]);
    const say = (s: string) => (yukleniyor ? '-' : gostergeler.filter(g => seviyesi(g) === s).length);
    const kart = (s: string) => {
        const acik = seviye.length === 1 && seviye[0] === s;
        return { active: acik, onClick: () => setSeviye(acik ? [] : [s]) };
    };
    const gorunen = useMemo(() => {
        const aranan = arama.trim().toLocaleLowerCase('tr-TR');
        return gostergeler
            .filter(g => (!seviye.length || seviye.includes(seviyesi(g))) && (!alan.length || alan.includes(g.alan)) && g.ad.toLocaleLowerCase('tr-TR').includes(aranan))
            .sort((a, b) => AGIRLIK[seviyesi(a)] - AGIRLIK[seviyesi(b)]);
    }, [gostergeler, seviye, alan, arama]);
    const temizle = () => { setArama(''); setSeviye([]); setAlan([]); };
    const eksikler = durum ? veriEksikleri(durum) : [];

    return (
        <div className="space-y-6">
            <PageHeader title="Ana Panel" subtitle="Risk göstergelerinin son değerleri, limitleri ve açık uyarılar" />

            {eksikler.length > 0 && (
                <Alert
                    variant="warning" title="Göstergelerin dayandığı veride eksik var" description={eksikler.join(' ')}
                    action={<Button size="sm" variant="secondary" yetki="RISK:DATA_UPLOAD" onClick={() => setYuklemeAcik(true)}>Dosyadan Yükle</Button>}
                />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Kritik Göstergeler" value={say('RED')} icon={AlertTriangle} color="red" infoTooltip="Kritik limitini aşan göstergeler" {...kart('RED')} />
                <StatCard title="Erken Uyarıdakiler" value={say('YELLOW')} icon={Gauge} color="amber" infoTooltip="Erken uyarı eşiğini aşan, kritik limitine ulaşmayan göstergeler" {...kart('YELLOW')} />
                <StatCard title="Hesaplanamayanlar" value={say(VERISIZ)} icon={HelpCircle} color="slate" infoTooltip="Verisi eksik olduğu için değeri bulunmayan göstergeler" {...kart(VERISIZ)} />
                <StatCard title="Açık Uyarılar" value={acikUyari ?? '-'} icon={Bell} color="purple" infoTooltip="Kapatılmamış limit aşımı uyarıları" onClick={() => router.push('/risk/alerts')} />
            </div>

            <PageToolbar
                searchPlaceholder="Gösterge ara..." searchValue={arama} onSearchChange={setArama}
                filters={
                    <DataFilterPanel
                        data={gostergeler} onClear={temizle}
                        fields={[
                            { id: 'seviye', label: 'Risk Seviyesi', accessor: seviyesi, value: seviye, onChange: setSeviye, staticOptions: SEVIYELER },
                            { id: 'alan', label: 'Alan', accessor: 'alan', value: alan, onChange: setAlan },
                        ]}
                    />
                }
                rightActions={
                    <>
                        <RefreshButton onClick={oku} />
                        <Button variant="secondary" yetki="RISK:CALCULATE" leftIcon={<Calculator size={16} />} isLoading={hesaplaniyor} onClick={hesapla}>Yeniden Hesapla</Button>
                        <Button yetki="RISK:DATA_UPLOAD" leftIcon={<FileUp size={16} />} onClick={() => setYuklemeAcik(true)}>Dosyadan Yükle</Button>
                    </>
                }
            />

            <DataTable<Gosterge>
                title="Risk Göstergeleri" description={tarih ? `Son hesaplama: ${formatDate(tarih)}` : undefined}
                data={gorunen} rowKey="kod" loading={yukleniyor} onRowClick={g => ac(g.kod)}
                columns={[
                    {
                        key: 'ad', header: 'Gösterge', grow: true, align: 'left', sortable: true, render: g => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900">{g.ad}</div>
                                {g.not && <div className="text-xs text-slate-500 line-clamp-1">{g.not}</div>}
                            </div>
                        ),
                    },
                    { key: 'alan', header: 'Alan', width: '160px', align: 'left', sortable: true, render: g => <span className="text-sm text-slate-600">{g.alan}</span> },
                    { key: 'deger', header: 'Değer', width: '150px', align: 'right', sortable: false, render: g => <span className="text-sm font-semibold tabular-nums text-slate-900">{g.deger === null ? '-' : gostergeDegeri(g.deger, g.birim)}</span> },
                    { key: 'uyari', header: 'Erken Uyarı Eşiği', width: '150px', align: 'right', sortable: false, render: g => <Limit g={g} seviye="YELLOW" /> },
                    { key: 'kritik', header: 'Kritik Limit', width: '130px', align: 'right', sortable: false, render: g => <Limit g={g} seviye="RED" /> },
                    { key: 'seviye', header: 'Risk Seviyesi', width: '140px', align: 'center', sortable: true, sortValue: g => AGIRLIK[seviyesi(g)], render: g => (g.seviye ? <StatusBadge type="risk" value={g.seviye} /> : <Badge>Hesaplanamadı</Badge>) },
                    {
                        key: 'actions', header: 'İşlemler', width: '90px', render: g => (
                            <TableActions items={[{ islem: 'incele', onClick: () => ac(g.kod) }, { islem: 'limitDuzenle', yetki: 'RISK:LIMIT_EDIT', hidden: !g.limitler.length, onClick: () => setLimiti(g) }]} />
                        ),
                    },
                ]}
                hasActiveFilters={!!arama || !!seviye.length || !!alan.length} onClearFilters={temizle}
                emptyIcon={Gauge} emptyTitle="Gösterge bulunamadı" emptyDescription="Seçtiğiniz süzgece uyan gösterge yok."
            />

            {secili && <GostergeDetayi key={secili} kod={secili} onClose={kapat} onDegisti={oku} />}
            {limiti && <LimitPenceresi gosterge={limiti} onClose={() => setLimiti(null)} onKaydedildi={() => { setLimiti(null); oku(); }} />}
            {yuklemeAcik && <VeriYuklemePenceresi onClose={() => setYuklemeAcik(false)} onYuklendi={oku} />}
        </div>
    );
}
