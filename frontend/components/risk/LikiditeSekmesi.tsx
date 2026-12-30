'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Download, Droplets, FileUp, Gauge, ShieldAlert } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import VeriYuklemePenceresi from '@/components/risk/VeriYuklemePenceresi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import MoneyText from '@/components/ui/MoneyText';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import type { Anlam } from '@/lib/anlam';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { hesapIletisi, type HaftalikLyo, type LikiditeVerisi, type LyoDurumu, type Pozisyon, type PozisyonGirisi, type Seviye } from '@/lib/risk-gosterge';
import { lyoRaporuIndir } from '@/lib/risk-rapor';
import { gostergeDegeri } from '@/lib/risk-uyari';
import { eksikler } from '@/lib/kapali';

const RENK: Record<Seviye, 'success' | 'warning' | 'danger'> = { GREEN: 'success', YELLOW: 'warning', RED: 'danger' };
const KART: Record<Seviye, Anlam> = { GREEN: 'success', YELLOW: 'warning', RED: 'danger' };
const oranYaz = (o: number | null | undefined) => (o == null ? '-' : gostergeDegeri(o, 'YUZDE'));

function Durum({ durum, durumlar }: { durum: LyoDurumu | null; durumlar: LikiditeVerisi['durumlar'] }) {
    return durum ? <Badge variant={RENK[durumlar[durum].seviye]}>{durumlar[durum].ad}</Badge> : <span className="text-slate-400">-</span>;
}

/** Günlük likidite pozisyonları, haftalık ortalamalar ve bildirim yükümlülükleri */
export default function LikiditeSekmesi() {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<LikiditeVerisi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [duzenlenen, setDuzenlenen] = useState<Pozisyon | 'yeni' | null>(null);
    const [silinen, setSilinen] = useState<Pozisyon | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [yuklemeAcik, setYuklemeAcik] = useState(false);
    const [indiriliyor, setIndiriliyor] = useState(false);

    const oku = useCallback(async () => {
        try {
            setVeri(await riskApi.getLiquidity());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Likidite pozisyonları okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const sil = async () => {
        if (!silinen) return;
        try {
            showToast(...hesapIletisi('Pozisyon silindi.', await riskApi.deletePosition(silinen.id, gerekce.trim())));
            setSilinen(null);
            setGerekce('');
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Likidite pozisyonu silinemedi.'), 'error');
        }
    };
    const raporIndir = async () => {
        setIndiriliyor(true);
        try {
            lyoRaporuIndir(await riskApi.getLyoReport());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Likidite raporu hazırlanamadı.'), 'error');
        } finally {
            setIndiriliyor(false);
        }
    };

    const hafta = veri?.sonHafta;
    const haftaDurumu = hafta?.durum && veri?.durumlar[hafta.durum];
    const son = veri?.pozisyonlar[0];
    const izleme = veri?.izleme;

    return (
        <div className="space-y-6">
            {haftaDurumu && hafta.durum !== 'UYUMLU' && <Alert variant={haftaDurumu.seviye === 'RED' ? 'error' : 'warning'} title={`Son haftanın ortalaması: ${haftaDurumu.ad}`} description={haftaDurumu.aciklama} />}
            {izleme?.gerekceBildirimi && <Alert variant="warning" title="Gerekçe bildirimi gerekiyor" description={`Haftalık ortalama ${izleme.ardisikErkenUyari} haftadır %${veri!.esikler.ERKEN_UYARI}'ün altında. Gerekçesini BDDK'ya bildirin.`} />}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <StatCard olcu title="Haftalık Ortalama" value={oranYaz(hafta?.ortalama)} icon={Gauge} tone={haftaDurumu ? KART[haftaDurumu.seviye] : 'neutral'} subtext={hafta ? `${formatDate(hafta.baslangic)} - ${formatDate(hafta.bitis)}` : undefined} infoTooltip="Son pozisyon gününde biten yedi günün ortalaması" />
                <StatCard olcu title="Son Günlük Oran" value={oranYaz(son?.oran)} icon={Droplets} subtext={son ? formatDate(son.tarih) : undefined} infoTooltip="Nakit girişlerinin nakit çıkışlarına oranı" />
                <StatCard olcu title="%200 Altında Geçen Hafta" value={izleme ? `${izleme.ardisikErkenUyari} / ${veri!.esikler.ARDISIK_HAFTA}` : '-'} icon={CalendarDays} tone="warning" infoTooltip="Üst üste %200'ün altında kalan hafta sayısı. Altı haftaya ulaşınca gerekçesi BDDK’ya bildirilir" />
                <StatCard olcu title="%100 Altında Kalan Hafta" value={izleme ? `${izleme.yillikIhlal} / ${veri!.esikler.YILLIK_IHLAL}` : '-'} icon={ShieldAlert} tone="danger" infoTooltip="Bu yıl asgari sınırın altında kapanan hafta sayısı ve bir yılda izin verilen en yüksek sayı" />
            </div>

            <PageToolbar onRefresh={oku}
                noSearch leftActions={<p className="text-sm text-slate-500">Oran, nakit ve likit varlıkların kısa vadeli yükümlülükler ile 30 günlük teslimat toplamına bölümüdür.</p>}
                rightActions={
                    <>
                        <Button variant="secondary" yetki="RISK:EXPORT" leftIcon={<Download size={16} />} isLoading={indiriliyor} disabled={!son && 'Henüz likidite verisi girilmedi.'} onClick={raporIndir}>Haftalık Rapor</Button>
                        <Button variant="secondary" yetki="RISK:DATA_UPLOAD" leftIcon={<FileUp size={16} />} onClick={() => setYuklemeAcik(true)}>Dosyadan Yükle</Button>
                    </>
                }
                showAddButton addButtonText="Yeni Pozisyon" addYetki="RISK:DATA_UPLOAD" onAddClick={() => setDuzenlenen('yeni')}
            />

            <DataTable<Pozisyon>
                title="Günlük Pozisyonlar" data={veri?.pozisyonlar ?? []} rowKey="id" loading={yukleniyor} paginated itemsPerPage={10} itemUnit="pozisyon"
                columns={[
                    { key: 'tarih', header: 'Tarih', width: '120px', align: 'left', sortable: true, render: p => <span className="text-sm font-medium tabular-nums text-slate-900">{formatDate(p.tarih)}</span> },
                    { key: 'nakit', sortValue: p => p.nakit, header: 'Nakit', align: 'right', render: p => <MoneyText value={p.nakit} /> },
                    { key: 'likitVarlik', sortValue: p => p.likitVarlik, header: 'Likit Varlık', align: 'right', render: p => <MoneyText value={p.likitVarlik} /> },
                    { key: 'kisaVadeliYukumluluk', sortValue: p => p.kisaVadeliYukumluluk, header: 'Kısa Vadeli Yükümlülük', align: 'right', render: p => <MoneyText value={p.kisaVadeliYukumluluk} /> },
                    { key: 'teslimatYukumlulugu', sortValue: p => p.teslimatYukumlulugu, header: '30 Günlük Teslimat', align: 'right', render: p => <MoneyText value={p.teslimatYukumlulugu} /> },
                    { key: 'oran', header: 'Oran', width: '110px', align: 'right', sortable: true, render: p => <span className="text-sm font-semibold tabular-nums text-slate-900">{oranYaz(p.oran)}</span> },
                    { key: 'durum', header: 'Durum', width: '180px', align: 'center', render: p => <Durum durum={p.durum} durumlar={veri!.durumlar} /> },
                    {
                        key: 'actions', render: p => (
                            <TableActions items={[{ islem: 'duzenle', yetki: 'RISK:DATA_UPLOAD', onClick: () => setDuzenlenen(p) }, { islem: 'sil', yetki: 'RISK:DELETE', onClick: () => setSilinen(p) }]} />
                        ),
                    },
                ]}
                emptyIcon={Droplets} emptyTitle="Pozisyon girilmemiş" emptyDescription="Günlük likidite pozisyonunu ekrandan girebilir ya da dosyadan yükleyebilirsiniz."
            />

            {!!izleme?.haftalar.length && (
                <DataTable<HaftalikLyo>
                    title="Haftalık Ortalamalar" description="Pazartesi ile pazar arasındaki günlük oranların ortalaması" data={izleme.haftalar} rowKey="baslangic" paginated itemsPerPage={6} itemUnit="hafta"
                    columns={[
                        { key: 'baslangic', header: 'Hafta', grow: true, align: 'left', render: h => <span className="text-sm tabular-nums text-slate-900">{formatDate(h.baslangic)} - {formatDate(h.bitis)}</span> },
                        { key: 'gunSayisi', header: 'Pozisyon Girilen Gün', width: '180px', align: 'center', render: h => <span className="text-sm tabular-nums text-slate-600">{h.gunSayisi}</span> },
                        { key: 'ortalama', header: 'Ortalama', width: '130px', align: 'right', render: h => <span className="text-sm font-semibold tabular-nums text-slate-900">{oranYaz(h.ortalama)}</span> },
                        { key: 'durum', header: 'Durum', width: '200px', align: 'center', render: h => <Durum durum={h.durum} durumlar={veri!.durumlar} /> },
                    ]}
                />
            )}

            {duzenlenen && <PozisyonPenceresi pozisyon={duzenlenen === 'yeni' ? null : duzenlenen} kayitli={veri?.pozisyonlar ?? []} onClose={() => setDuzenlenen(null)} onKaydedildi={() => { setDuzenlenen(null); oku(); }} />}
            {yuklemeAcik && <VeriYuklemePenceresi tur="LIKIDITE" onClose={() => setYuklemeAcik(false)} onYuklendi={oku} />}
            <ConfirmModal requireReason reason={gerekce} onReasonChange={setGerekce} isOpen={!!silinen} onClose={() => { setSilinen(null); setGerekce(''); }} onConfirm={sil} title="Pozisyonu Sil" message={silinen ? `${formatDate(silinen.tarih)} tarihli pozisyon silinecek ve göstergeler yeniden hesaplanacak.` : ''} confirmText="Sil" variant="danger" />
        </div>
    );
}

const TUTARLAR = [
    ['nakit', 'Nakit', 'Kasa ve vadesiz hesaplar'], ['likitVarlik', 'Likit varlık', 'Kısa sürede nakde çevrilebilen varlıklar'],
    ['kisaVadeliYukumluluk', 'Kısa vadeli yükümlülük', 'Kısa vadeli borçlar ve cayma iadeleri'], ['teslimatYukumlulugu', '30 günlük teslimat yükümlülüğü', 'Önümüzdeki 30 günde yapılacak tahsisatlar'],
] as const;
type TutarAlani = (typeof TUTARLAR)[number][0];

function PozisyonPenceresi({ pozisyon, kayitli, onClose, onKaydedildi }: { pozisyon: Pozisyon | null; kayitli: Pozisyon[]; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [tarih, setTarih] = useState(pozisyon?.tarih.slice(0, 10) ?? '');
    const [tutar, setTutar] = useState<Record<TutarAlani, string>>(() => Object.fromEntries(TUTARLAR.map(([a]) => [a, pozisyon ? String(pozisyon[a]) : ''])) as Record<TutarAlani, string>);
    const [bekliyor, setBekliyor] = useState(false);
    const n = (a: TutarAlani) => Number(tutar[a] || 0);
    const cikis = n('kisaVadeliYukumluluk') + n('teslimatYukumlulugu');
    const oran = cikis > 0 ? ((n('nakit') + n('likitVarlik')) / cikis) * 100 : null;
    const ayniGun = !pozisyon && kayitli.some(p => p.tarih.slice(0, 10) === tarih);

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const giris: PozisyonGirisi = { tarih, nakit: n('nakit'), likitVarlik: n('likitVarlik'), kisaVadeliYukumluluk: n('kisaVadeliYukumluluk'), teslimatYukumlulugu: n('teslimatYukumlulugu') };
            showToast(...hesapIletisi('Pozisyon kaydedildi.', await riskApi.savePosition(giris)));
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Likidite pozisyonu kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title={pozisyon ? 'Pozisyonu Düzenle' : 'Yeni Pozisyon'} altBaslik={pozisyon ? formatDate(pozisyon.tarih) : undefined} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki="RISK:DATA_UPLOAD" loading={bekliyor} disabled={eksikler(!tarih && 'Pozisyon tarihini seçin.', TUTARLAR.some(([a]) => tutar[a] === '') ? 'Tutarların hepsini yazın, olmayanlara 0 yazın.' : cikis <= 0 && 'Toplam çıkış sıfırdan büyük olmalı.')} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                {!pozisyon && <div className="sm:w-1/2 sm:pr-2"><DatePicker label="Pozisyon Tarihi" required value={tarih} onChange={setTarih} /></div>}
                {ayniGun && <Alert size="sm" variant="warning" title="Bu gün için kayıtlı bir pozisyon var" description="Kaydederseniz kayıtlı tutarların yerine bunlar geçer." />}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {TUTARLAR.map(([alan, ad, aciklama]) => <MoneyInput key={alan} label={ad} required helperText={aciklama} value={tutar[alan]} onChange={e => setTutar(t => ({ ...t, [alan]: e.target.value }))} />)}
                </div>
                <DetailMetaGrid
                    columns={3}
                    items={[
                        { label: 'Toplam Giriş', value: <MoneyText value={n('nakit') + n('likitVarlik')} /> }, { label: 'Toplam Çıkış', value: <MoneyText value={cikis} /> },
                        { label: 'Likidite Yeterlilik Oranı', value: <span className="text-sm font-bold tabular-nums">{oranYaz(oran)}</span> },
                    ]}
                />
            </div>
        </Modal>
    );
}
