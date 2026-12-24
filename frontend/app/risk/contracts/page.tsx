'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Download, FileText, FileUp } from 'lucide-react';
import VeriYuklemePenceresi from '@/components/risk/VeriYuklemePenceresi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyText from '@/components/ui/MoneyText';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { GECIKME_ARALIKLARI, SOZLESME_DURUMU, type SozlesmeDetayi, type SozlesmeSatiri } from '@/lib/risk-gosterge';
import { takipRaporuIndir } from '@/lib/risk-rapor';

const DURUMLAR = Object.entries(SOZLESME_DURUMU).map(([value, label]) => ({ value, label }));
const FINANSMAN_KONUSU: Record<string, string> = { KONUT: 'Konut', CATILI_IS_YERI: 'Çatılı İş Yeri', TASIT: 'Taşıt' };
const PLAN_TURU: Record<string, string> = { CEKILISLI: 'Çekilişli', MUSTERI_BAZLI: 'Müşteri Bazlı' };
const HAREKET_TURU: Record<string, string> = { ODEME: 'Taksit Ödemesi', PESINAT: 'Peşinat', IADE: 'İade', TAHSISAT_ODEMESI: 'Tahsisat Ödemesi' };

function Gecikme({ gun }: { gun: number | null }) {
    if (gun === null) return <span className="text-sm text-slate-400">Bilgi yok</span>;
    return <span className={`text-sm tabular-nums ${gun > 90 ? 'font-semibold text-red-700' : gun > 0 ? 'font-medium text-amber-700' : 'text-slate-600'}`}>{gun ? `${gun.toLocaleString('tr-TR')} gün` : 'Yok'}</span>;
}

export default function SozlesmePortfoyu() {
    const { showToast } = useToast();
    const [secili, setSecili] = useState<string | null>(null);
    const [yuklemeAcik, setYuklemeAcik] = useState(false);
    const [indiriliyor, setIndiriliyor] = useState(false);
    const liste = useSunucuListesi(
        ({ suzgec, ...i }) => riskApi.getContracts({ ...i, durum: suzgec.durum.join(','), gecikme: suzgec.gecikme.join(',') }),
        { sira: { sutun: 'baslangic', yon: 'desc' }, suzgec: { durum: [] as string[], gecikme: [] as string[] }, hata: 'Sözleşmeler okunamadı.' },
    );
    const { veri } = liste;
    const say = (d: string) => (veri ? (veri.ozet[d] ?? 0).toLocaleString('tr-TR') : '-');

    const raporIndir = async () => {
        setIndiriliyor(true);
        try {
            takipRaporuIndir(await riskApi.getNplReport());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Takipteki alacak raporu hazırlanamadı.'), 'error');
        } finally {
            setIndiriliyor(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Sözleşme Portföyü" subtitle="Risk göstergelerinin dayandığı tasarruf finansman sözleşmeleri" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Aktif" value={say('AKTIF')} icon={FileText} color="blue" {...liste.kart('durum', ['AKTIF'])} />
                <StatCard title="Takipte" value={say('TAKIPTE')} icon={AlertTriangle} color="red" {...liste.kart('durum', ['TAKIPTE'])} />
                <StatCard title="Tamamlandı" value={say('TAMAMLANDI')} icon={CheckCircle2} color="emerald" {...liste.kart('durum', ['TAMAMLANDI'])} />
                <StatCard title="İptal" value={say('IPTAL')} icon={Ban} color="slate" {...liste.kart('durum', ['IPTAL'])} />
            </div>

            <PageToolbar
                searchPlaceholder="Sözleşme no ya da müşteri ara..." searchValue={liste.arama} onSearchChange={liste.setArama}
                filters={
                    <DataFilterPanel
                        data={[]} onClear={liste.temizle}
                        fields={[
                            { id: 'durum', label: 'Durum', accessor: () => null, value: liste.suzgec.durum, onChange: v => liste.suz('durum', v), staticOptions: DURUMLAR },
                            { id: 'gecikme', label: 'Gecikme', accessor: () => null, value: liste.suzgec.gecikme, onChange: v => liste.suz('gecikme', v), staticOptions: GECIKME_ARALIKLARI },
                        ]}
                    />
                }
                rightActions={
                    <>
                        <RefreshButton onClick={liste.yenile} />
                        <Button variant="secondary" yetki="RISK:EXPORT" leftIcon={<Download size={16} />} isLoading={indiriliyor} onClick={raporIndir}>Takipteki Alacak Raporu</Button>
                        <Button yetki="RISK:DATA_UPLOAD" leftIcon={<FileUp size={16} />} onClick={() => setYuklemeAcik(true)}>Dosyadan Yükle</Button>
                    </>
                }
            />

            <DataTable<SozlesmeSatiri>
                data={veri?.items ?? []} rowKey="no" onRowClick={s => setSecili(s.no)}
                columns={[
                    { key: 'no', header: 'Sözleşme No', width: '170px', align: 'left', sortable: true, render: s => <span className="text-sm font-medium tabular-nums text-slate-900">{s.no}</span> },
                    {
                        key: 'musteri', header: 'Müşteri', grow: true, align: 'left', sortable: true, render: s => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-1">{s.musteri}</div>
                                {(s.sube || s.bolge) && <div className="text-xs text-slate-500">{[s.sube, s.bolge].filter(Boolean).join(', ')}</div>}
                            </div>
                        ),
                    },
                    { key: 'tutar', header: 'Sözleşme Tutarı', width: '160px', align: 'right', sortable: true, render: s => <MoneyText value={s.tutar} /> },
                    { key: 'baslangic', header: 'Başlangıç ve Vade', width: '150px', sortable: true, render: s => <div className="text-sm tabular-nums text-slate-600">{formatDate(s.baslangic)}<div className="text-xs text-slate-500">{s.vade} ay</div></div> },
                    { key: 'planlananTeslim', header: 'Teslim', width: '130px', sortable: true, render: s => (
                        <div className="text-sm tabular-nums text-slate-600">{formatDate(s.gerceklesenTeslim ?? s.planlananTeslim)}{(s.gerceklesenTeslim || s.planlananTeslim) && <div className="whitespace-nowrap text-xs text-slate-500">{s.gerceklesenTeslim ? 'Teslim edildi' : 'Planlanan'}</div>}</div>
                    ) },
                    { key: 'gecikme', header: 'Gecikme', width: '110px', align: 'right', sortable: true, render: s => <Gecikme gun={s.gecikme} /> },
                    { key: 'durum', header: 'Durum', width: '130px', sortable: true, render: s => <StatusBadge value={SOZLESME_DURUMU[s.durum] ?? s.durum} /> },
                    { key: 'actions', header: 'İşlemler', width: '90px', render: s => <TableActions items={[{ islem: 'incele', onClick: () => setSecili(s.no) }]} /> },
                ]}
                emptyIcon={FileText} emptyTitle="Sözleşme bulunamadı" emptyDescription={liste.suzulu ? 'Seçtiğiniz süzgece uyan sözleşme yok.' : 'Sözleşme portföyünü dosyadan yükleyin.'}
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="sözleşme"
            />

            {secili && <SozlesmePenceresi no={secili} onClose={() => setSecili(null)} />}
            {yuklemeAcik && <VeriYuklemePenceresi onClose={() => setYuklemeAcik(false)} onYuklendi={liste.yenile} />}
        </div>
    );
}

function SozlesmePenceresi({ no, onClose }: { no: string; onClose: () => void }) {
    const { showToast } = useToast();
    const [s, setS] = useState<SozlesmeDetayi | null>(null);
    useEffect(() => {
        riskApi.getContract(no).then(setS).catch(e => { showToast(getUserErrorMessage(e, 'Sözleşme okunamadı.'), 'error'); onClose(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [no, showToast]);
    const tarih = (t: string | null) => (t ? formatDate(t) : null);

    return (
        <Modal isOpen onClose={onClose} title="Sözleşme Detayı" altBaslik={no} size="xl" footer={<ModalFooter onCancel={onClose} />}>
            {!s ? <LoadingState message="Sözleşme okunuyor..." /> : (
                <div className="space-y-5">
                    <DetailMetaGrid
                        columns={4}
                        items={[
                            { label: 'Müşteri', value: s.musteri.ad, colSpan: 2 }, { label: 'Müşteri Türü', value: s.musteri.tuzel ? 'Tüzel kişi' : 'Gerçek kişi' }, { label: 'Durum', value: <StatusBadge value={SOZLESME_DURUMU[s.durum] ?? s.durum} /> },
                            { label: 'Bölge', value: s.musteri.bolge }, { label: 'Şube', value: s.musteri.sube }, { label: 'Risk Grubu', value: s.musteri.riskGrubu }, { label: 'Gecikme', value: <Gecikme gun={s.gecikme} /> },
                        ]}
                    />
                    <DetailMetaGrid
                        columns={4}
                        items={[
                            { label: 'Sözleşme Tutarı', value: <MoneyText value={s.tutar} /> }, { label: 'Taksit', value: <MoneyText value={s.taksit} /> }, { label: 'Geciken Tutar', value: s.gecikenTutar === null ? null : <MoneyText value={s.gecikenTutar} /> }, { label: 'Vade', value: `${s.vade} ay` },
                            { label: 'Başlangıç', value: tarih(s.baslangic) }, { label: 'Planlanan Teslim', value: tarih(s.planlananTeslim) }, { label: 'Gerçekleşen Teslim', value: tarih(s.gerceklesenTeslim) },
                            s.durum === 'IPTAL' ? { label: 'İptal Tarihi', value: tarih(s.iptalTarihi) } : { label: 'Finansman Vadesi', value: s.finansmanVadesi && `${s.finansmanVadesi} ay` },
                            { label: 'Finansman Konusu', value: s.finansmanKonusu && (FINANSMAN_KONUSU[s.finansmanKonusu] ?? s.finansmanKonusu) }, { label: 'Plan Türü', value: s.planTuru && (PLAN_TURU[s.planTuru] ?? s.planTuru) }, { label: 'Grup No', value: s.grupNo },
                        ]}
                    />
                    <DataTable
                        title="Hesap Hareketleri" description={s.hareketler.length === 24 ? 'Son 24 hareket gösteriliyor.' : undefined} data={s.hareketler} rowKey="id" paginated itemsPerPage={6} itemUnit="hareket"
                        columns={[
                            { key: 'tarih', header: 'Tarih', width: '140px', align: 'left', render: h => <span className="text-sm tabular-nums text-slate-700">{formatDate(h.tarih)}</span> },
                            { key: 'tip', header: 'Hareket', grow: true, align: 'left', render: h => <span className="text-sm text-slate-700">{HAREKET_TURU[h.tip] ?? h.tip}</span> },
                            { key: 'tutar', header: 'Tutar', width: '180px', align: 'right', render: h => <MoneyText value={h.tutar} /> },
                        ]}
                        emptyTitle="Hareket kaydı yok" emptyDescription="Bu sözleşme için aktarılmış ödeme hareketi bulunmuyor."
                    />
                </div>
            )}
        </Modal>
    );
}
