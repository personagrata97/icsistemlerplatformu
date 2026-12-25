'use client';


import React, { useState } from 'react';
import StatCard from '@/components/ui/StatCard';
import Checkbox from '@/components/ui/Checkbox';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import MoneyText from '@/components/ui/MoneyText';
import ConfirmModal from '@/components/ConfirmModal';
import { ShieldAlert, AlertOctagon, UserCheck, ShieldCheck, Activity, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';

import { useEffect } from 'react';
import { sanctionApi } from '@/lib/sanction-api';
import { useAuth } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';

const UST_ONAY: Record<string, string> = { BEKLIYOR: 'Onay Bekliyor', ONAYLANDI: 'Onaylandı', REDDEDILDI: 'Reddedildi', ONAY_GEREKMIYOR: 'Onay Gerekmiyor' };
const PUAN_DUZEYI: Record<string, string> = { YUKSEK: 'Yüksek', ORTA: 'Orta', DUSUK: 'Düşük' };

function EnhancedDueDiligencePageContent() {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const onaylayabilir = yetkili('SANCTION:MATCH_APPROVE');
    const [activeTab, setActiveTab] = useUrlTab(['edd', 'kyc'] as const, 'edd');
    const [selectedSignal, setSelectedSignal] = useState<any>(null);
    const [selectedEddForApproval, setSelectedEddForApproval] = useState<any>(null);
    const [approvalNote, setApprovalNote] = useState('');
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [signals, setSignals] = useState<any[]>([]);
    const [eddRecords, setEddRecords] = useState<any[]>([]);

    // KYC Risk Skorlama state
    const [kycLoading, setKycLoading] = useState(false);
    const [kycEvaluating, setKycEvaluating] = useState(false);
    const [kycSummary, setKycSummary] = useState<{ total: number; yuksek: number; orta: number; dusuk: number; autoEddCreated: number }>({
        total: 0,
        yuksek: 0,
        orta: 0,
        dusuk: 0,
        autoEddCreated: 0,
    });
    const [kycItems, setKycItems] = useState<any[]>([]);

    // Form States
    const [iddiaTuru, setIddiaTuru] = useState('KARAPARA');
    const [iddiaAsamasi, setIddiaAsamasi] = useState('SORUSTURMA');
    const [kaynakAd, setKaynakAd] = useState('');
    const [kaynakTarih, setKaynakTarih] = useState(() => new Date().toISOString().split('T')[0]);
    const [guvenilirlikSkoru, setGuvenilirlikSkoru] = useState('ORTA');
    const [kaynakBaglantisi, setKaynakBaglantisi] = useState('');

    // Checklist States (Uyum sorumlusu doğruladıkça işaretlemelidir)
    const [ticaretSicil, setTicaretSicil] = useState(false);
    const [resmiGazete, setResmiGazete] = useState(false);
    const [tmsfListesi, setTmsfListesi] = useState(false);
    const [acikKaynak, setAcikKaynak] = useState(false);
    const [kurumIci, setKurumIci] = useState(false);

    // Decision State
    const [karar, setKarar] = useState<'ISLEME_DEVAM' | 'SARTLI_DEVAM' | 'ISLEMI_REDDET_SIB'>('SARTLI_DEVAM');
    const [kararGerekcesi, setKararGerekcesi] = useState('');
    const [kanitDosya, setKanitDosya] = useState<string | null>(null);

    const loadData = async () => {
        setLoading(true);
        try {
            const [sigData, eddData] = await Promise.all([
                sanctionApi.getSignals(undefined, { page: 1, pageSize: 1000 }),
                sanctionApi.getEDDRecords({ page: 1, pageSize: 1000 })
            ]);
            const sigItems = sigData?.items || (Array.isArray(sigData) ? sigData : []);
            const eddItems = eddData?.items || (Array.isArray(eddData) ? eddData : []);
            setSignals(sigItems);
            setEddRecords(eddItems);
        } catch (e: any) {
            showToast(e?.message || 'İncelemeler okunamadı.', 'error');
            setSignals([]);
            setEddRecords([]);
        } finally {
            setLoading(false);
        }
    };

    const handleApproveEdd = async (decision: 'ONAYLANDI' | 'REDDEDILDI') => {
        if (!selectedEddForApproval) return;
        setSubmitting(true);
        try {
            await sanctionApi.approveEDDRecord(selectedEddForApproval.id, decision, approvalNote.trim() || undefined);
            showToast(`İnceleme kararı ${decision === 'ONAYLANDI' ? 'onaylandı' : 'reddedildi'}.`, 'success');
            setSelectedEddForApproval(null);
            setApprovalNote('');
            await loadData();
        } catch (e: any) {
            showToast(e?.message || 'Onay kararı kaydedilemedi.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const loadKycScores = async () => {
        setKycLoading(true);
        try {
            const res = await sanctionApi.getKycRiskScores();
            if (res?.summary) setKycSummary(res.summary);
            setKycItems(Array.isArray(res?.items) ? res.items : []);
        } catch (e: any) {
            showToast(e?.message || 'KYC risk skorları yüklenemedi.', 'error');
        } finally {
            setKycLoading(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'kyc') {
            loadKycScores();
        }
    }, [activeTab]);

    const handleEvaluateAllKyc = async () => {
        setKycEvaluating(true);
        try {
            const res = await sanctionApi.evaluateAllKyc();
            if (res?.summary) setKycSummary(res.summary);
            setKycItems(Array.isArray(res?.items) ? res.items : []);
            const createdCount = res?.summary?.autoEddCreated ?? 0;
            showToast(
                createdCount > 0
                    ? `Müşteri risk puanları hesaplandı, ${createdCount} yüksek riskli müşteri incelemeye alındı.`
                    : 'Müşteri risk puanları hesaplandı. Yeni inceleme gerektiren müşteri yok.',
                createdCount > 0 ? 'warning' : 'success'
            );
            if (createdCount > 0) await loadData();
        } catch (e: any) {
            showToast(e?.message || 'KYC değerlendirmesi çalıştırılamadı.', 'error');
        } finally {
            setKycEvaluating(false);
        }
    };

    const handleOpenEDD = (sig: any) => {
        setSelectedSignal(sig);
        setKaynakAd(sig?.kaynak || '');
        setKaynakBaglantisi(sig?.kaynakUrl || '');
        setTicaretSicil(false);
        setResmiGazete(false);
        setTmsfListesi(false);
        setAcikKaynak(false);
        setKurumIci(false);
        setKararGerekcesi('');
        setKanitDosya(null);
    };

    const handleSaveEDD = () => {
        if (!kararGerekcesi.trim()) {
            showToast('Kararın gerekçesini yazın.', 'warning');
            return;
        }
        setIsConfirmOpen(true);
    };

    const handleConfirmSubmit = async () => {
        if (!selectedSignal) return;
        setSubmitting(true);
        try {
            await sanctionApi.createEDDRecord({
                musteriId: selectedSignal.musteriId || selectedSignal.id,
                signalId: selectedSignal.id,
                iddiaTuru,
                iddiaAsamasi,
                kaynakAd,
                kaynakTarih,
                guvenilirlikSkoru,
                ticaretSicilKontrol: ticaretSicil,
                resmiGazeteKontrol: resmiGazete,
                tmsfKontrol: tmsfListesi,
                acikKaynakKontrol: acikKaynak,
                kurumIciKontrol: kurumIci,
                kanitDosyaUrl: kanitDosya,
                kaynakBaglantisi,
                karar,
                kararGerekcesi,
            });
            showToast('İnceleme kararı onaya gönderildi.', 'success');
            await loadData();
            setIsConfirmOpen(false);
            setSelectedSignal(null);
        } catch (e: any) {
            showToast(e.message || 'İnceleme kararı kaydedilemedi.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const getRiskLevel = (s: any) => (s.riskPuani >= 85 ? 'Yüksek' : 'Orta');
    const liste = useListe(signals, {
        ara: { musteri: s => s.musteriAd, kimlikNo: s => s.tcknVkn, kural: s => s.kuralAd, gerekce: s => s.tetiklenmeSebebi || s.sebeb },
        suzgec: { riskSeviyesi: { deger: getRiskLevel, secenekler: secenekler(['Yüksek', 'Orta']) }, durum: { deger: s => (s.durum === 'ACIK' ? 'İnceleme Bekliyor' : s.durum === 'UST_ONAY_BEKLIYOR' ? 'Onay Bekliyor' : 'Tamamlandı'), secenekler: secenekler(['İnceleme Bekliyor', 'Onay Bekliyor', 'Tamamlandı']) } },
        yenile: () => loadData(),
    });
    const puanlar = useListe(kycItems, { ara: { musteri: k => k.musteriAd, uyruk: k => k.uyruk, gerekce: k => k.factors }, suzgec: { riskSeviyesi: { deger: k => PUAN_DUZEYI[k.riskTier], secenekler: secenekler(['Yüksek', 'Orta', 'Düşük']) } }, yenile: () => loadKycScores() });

    const openSignalsCount = signals.filter((s) => s.durum === 'ACIK').length;
    const kararlar = useListe(eddRecords, {
        ara: { musteri: e => e.musteriAd, kimlikNo: e => e.tcknVkn },
        suzgec: { durum: { deger: e => UST_ONAY[e.ustOnayDurumu] ?? UST_ONAY.BEKLIYOR, secenekler: secenekler([...new Set(Object.values(UST_ONAY))]) } },
        yenile: () => loadData(),
    });
    const currentActorName = (user?.displayName || user?.username || '').trim().toLocaleLowerCase('tr-TR');

    return (
        <div className="space-y-6">
            <SegmentedTabs
                activeTab={activeTab}
                onChange={(id) => setActiveTab(id as 'edd' | 'kyc')}
                tabs={[
                    { id: 'edd', label: 'Sıkılaştırılmış Tedbirler', icon: ShieldAlert, count: openSignalsCount },
                    { id: 'kyc', label: 'Müşteri Risk Puanları', icon: Activity, count: kycSummary.yuksek || undefined },
                ]}
            />

            {activeTab === 'edd' && (
                <>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                    title="İnceleme Bekleyen"
                    value={openSignalsCount}
                    icon={ShieldAlert}
                    tone="danger"
                    {...liste.kart('durum', ['İnceleme Bekliyor'])}
                />
                <StatCard
                    title="Karar Verilen"
                    value={eddRecords.length}
                    icon={ShieldCheck}
                    {...kararlar.kart('durum', [])}
                />
                <StatCard
                    title="Onay Bekleyen"
                    value={kararlar.say('durum', ['Onay Bekliyor'])}
                    icon={AlertOctagon}
                    tone="warning"
                    infoTooltip="Şartlı devam ya da ret kararı verilmiş, üst onay bekleyen kayıtlar"
                    {...kararlar.kart('durum', ['Onay Bekliyor'])}
                />
                <StatCard
                    title="Onaylanan"
                    value={kararlar.say('durum', ['Onaylandı', 'Onay Gerekmiyor'])}
                    icon={UserCheck}
                    tone="success"
                    {...kararlar.kart('durum', ['Onaylandı', 'Onay Gerekmiyor'])}
                />
            </div>

            <div className="space-y-4">
                <PageToolbar cubuk={liste.cubuk} />

                <DataTable
                    data={liste.satirlar}
                    columns={[
                        {
                            key: 'id',
                            header: 'Uyarı No',
                            width: '130px',
                            render: (item: any) => (
                                <code className="tabular-nums text-xs font-bold text-red-800 bg-red-50 px-2 py-1 rounded">
                                    {item.id}
                                </code>
                            )
                        },
                        {
                            key: 'musteriAd',
                            header: 'Müşteri Ad Soyad / VKN',
                            sortable: true,
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-slate-900">{item.musteriAd || item.musteriId}</div>
                                    <div className="text-2xs text-slate-500 tabular-nums">Kimlik/VKN: {item.tcknVkn || '-'}</div>
                                </div>
                            )
                        },
                        {
                            key: 'kuralAd',
                            header: 'Kural',
                            render: (item: any) => (
                                <div>
                                    <div className="font-semibold text-slate-800">{item.kuralAd}</div>
                                    <div className="text-2xs text-red-700">{item.tetiklenmeSebebi || item.sebeb || '-'}</div>
                                </div>
                            )
                        },
                        {
                            key: 'riskPuani',
                            header: 'Risk Skoru',
                            width: '120px',
                            render: (item: any) => (
                                <StatusBadge value={item.riskPuani >= 85 ? 'Yüksek' : 'Orta'} type="risk" />
                            )
                        },
                        {
                            key: 'actions',
                            render: (item: any) => (
                                <TableActions items={[
                                    { islem: 'degerlendir', onClick: () => handleOpenEDD(item) },
                                ]} />
                            )
                        }
                    ]}
                    loading={loading}
                    paginated
                    itemsPerPage={10}
                    rowKey="id"
                    {...liste.tablo}
                />
            </div>

            {/* Karara Bağlanan EDD Kayıtları ve üst onayları */}
            <div className="space-y-3 pt-2">
                <PageToolbar cubuk={kararlar.cubuk} />
                <DataTable
                    title="Karar Verilen İncelemeler"
                    loading={loading}
                    columns={[
                        {
                            key: 'musteriAd',
                            header: 'Müşteri / VKN',
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-slate-900">{item.musteriAd || item.musteriId}</div>
                                    <div className="text-2xs text-slate-500 tabular-nums">Kimlik/VKN: {item.tcknVkn || '-'}</div>
                                </div>
                            )
                        },
                        {
                            key: 'karar',
                            header: 'Uyum Kararı',
                            width: '170px',
                            render: (item: any) => (
                                <StatusBadge
                                    value={
                                        item.karar === 'ISLEMI_REDDET_SIB'
                                            ? 'Kritik'
                                            : item.karar === 'SARTLI_DEVAM'
                                                ? 'Yüksek'
                                                : 'Düşük'
                                    }
                                    type="risk"
                                />
                            )
                        },
                        {
                            key: 'inceleyenUser',
                            header: 'İnceleyen / Onaylayan',
                            width: '190px',
                            render: (item: any) => (
                                <div className="text-xs text-slate-700">
                                    <div><strong>İnceleyen:</strong> {item.inceleyenUser || '-'}</div>
                                    {item.onaylayanUser && <div className="text-2xs text-emerald-700"><strong>Onaylayan:</strong> {item.onaylayanUser}</div>}
                                </div>
                            )
                        },
                        {
                            key: 'ustOnayDurumu',
                            header: 'Üst Onay Durumu',
                            width: '150px',
                            render: (item: any) => <StatusBadge value={UST_ONAY[item.ustOnayDurumu] ?? UST_ONAY.BEKLIYOR} />
                        },
                        {
                            key: 'created_at',
                            header: 'Tarih',
                            width: '120px',
                            render: (item: any) => <DateDisplay date={item.created_at} format="datetime" />
                        },
                        {
                            key: 'actions',
                            render: (item: any) => {
                                const isSelf = String(item.inceleyenUser || '').trim().toLocaleLowerCase('tr-TR') === currentActorName;
                                if (!onaylayabilir || item.ustOnayDurumu !== 'BEKLIYOR') {
                                    return <span className="text-xs text-slate-400">-</span>;
                                }
                                if (isSelf) {
                                    return <span className="text-2xs text-amber-700 font-medium">Üst onay bekliyor</span>;
                                }
                                return <TableActions items={[{ islem: 'degerlendir', onClick: () => { setSelectedEddForApproval(item); setApprovalNote(''); } }]} />;
                            }
                        }
                    ]}
                    data={kararlar.satirlar}
                    rowKey="id"
                    {...kararlar.tablo}
                />
            </div>
                </>
            )}

            {activeTab === 'kyc' && (
                <div className="space-y-5">
                    <Alert
                        variant="info"
                        title="Müşteri risk puanı 0 ile 100 arasındadır"
                        description="Yaptırım eşleşmesi, şüpheli işlem vakası, olumsuz haber, riskli ülke uyruğu, sözleşme tutarı ve kısa sürede devir ya da cayma puanı artırır. 75 ve üzeri sıkılaştırılmış incelemeye alınır."
                    />

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <StatCard title="Puanlanan Müşteri" value={kycSummary.total} icon={UserCheck} {...puanlar.kart('riskSeviyesi', [])} />
                        <StatCard title="Yüksek Risk" value={kycSummary.yuksek} icon={ShieldAlert} risk="Yüksek" {...puanlar.kart('riskSeviyesi', ['Yüksek'])} />
                        <StatCard title="Orta Risk" value={kycSummary.orta} icon={AlertOctagon} risk="Orta" {...puanlar.kart('riskSeviyesi', ['Orta'])} />
                        <StatCard title="Düşük Risk" value={kycSummary.dusuk} icon={ShieldCheck} risk="Düşük" {...puanlar.kart('riskSeviyesi', ['Düşük'])} />
                    </div>

                    <PageToolbar
                        cubuk={puanlar.cubuk}
                        rightActions={
                            <Button
                                variant="primary"
                                isLoading={kycEvaluating}
                                leftIcon={<RefreshCw size={16} />}
                                onClick={handleEvaluateAllKyc}
                            >
                                Risk Puanlarını Hesapla
                            </Button>
                        }
                    />

                    <DataTable
                        data={puanlar.satirlar}
                        loading={kycLoading}
                        rowKey="musteriId"
                        columns={[
                            {
                                key: 'musteriAd',
                                header: 'Müşteri Ad Soyad',
                                sortable: true,
                                render: (item: any) => (
                                    <div>
                                        <div className="font-bold text-slate-900">{item.musteriAd}</div>
                                        <div className="text-2xs text-slate-500 tabular-nums">
                                            {item.musteriTuru} • Uyruk: {item.uyruk} • {item.tckn}
                                        </div>
                                    </div>
                                )
                            },
                            {
                                key: 'toplamPortfoy',
                                header: 'Toplam Sözleşme Hacmi',
                                align: 'right',
                                width: '170px',
                                render: (item: any) => <MoneyText value={item.toplamPortfoy || 0} />
                            },
                            {
                                key: 'score',
                                header: 'KYC/AML Skoru',
                                width: '130px',
                                sortable: true,
                                align: 'center',
                                render: (item: any) => (
                                    <Badge variant={item.score >= 75 ? 'danger' : item.score >= 40 ? 'warning' : 'success'} size="sm">
                                        {item.score} / 100
                                    </Badge>
                                )
                            },
                            {
                                key: 'riskTier',
                                header: 'Risk Seviyesi',
                                width: '130px',
                                render: (item: any) => (
                                    <StatusBadge
                                        value={PUAN_DUZEYI[item.riskTier]}
                                        type="risk"
                                    />
                                )
                            },
                            {
                                key: 'factors',
                                header: 'Tetikleyici Risk Faktörleri',
                                render: (item: any) => (
                                    <div className="text-xs text-slate-600">
                                        {item.factors?.length > 0 ? item.factors.join(' • ') : 'Standart müşteri profili'}
                                    </div>
                                )
                            },
                            {
                                key: 'eddTriggered',
                                header: 'İnceleme',
                                width: '140px',
                                align: 'center',
                                render: (item: any) => (
                                    <Badge variant={item.eddTriggered ? 'danger' : item.eddRequired ? 'warning' : 'gray'} size="sm">
                                        {item.eddTriggered ? 'İncelemede' : item.eddRequired ? 'Gerekli' : 'Gerekmiyor'}
                                    </Badge>
                                )
                            }
                        ]}
                        {...puanlar.tablo}
                    />
                </div>
            )}

            {/* Modal: EDD Workspace */}
            {selectedSignal && (
                <Modal
                    isOpen={!!selectedSignal}
                    onClose={() => setSelectedSignal(null)}
                    title="Genişletilmiş Durum Tespiti"
                altBaslik={selectedSignal.musteriAd}
                    size="xl"
                    footer={<ModalFooter onCancel={() => setSelectedSignal(null)} onSubmit={handleSaveEDD} submitText="Onaya Gönder" submitVariant="danger" />}
                >
                    <div className="space-y-6 text-sm text-slate-700">
                        {/* Upper Block */}
                        <div className="p-4 bg-red-50 border border-red-200 rounded-xl grid grid-cols-2 gap-3 text-xs">
                            <div><strong>Müşteri Künyesi:</strong> {selectedSignal.musteriAd} ({selectedSignal.tcknVkn})</div>
                            <div><strong>Talep Edilen İşlem:</strong> {selectedSignal.islemTuru}</div>
                            <div><strong>Kural:</strong> {selectedSignal.kuralAd}</div>
                            <div><strong>Risk Puanı:</strong> <span className="font-bold text-red-700">%{selectedSignal.riskPuani} ({selectedSignal.onemDuzeyi})</span></div>
                        </div>

                        {/* Checklist Block */}
                        <div>
                            <div className="text-xs font-bold text-slate-900 mb-2">1. Resmî Araştırma Kontrol Listesi (Checklist)</div>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl text-xs border border-slate-200">
                                <Checkbox label="Ticaret Sicil Gazetesi" checked={ticaretSicil} onChange={checked => setTicaretSicil(checked)} />
                                <Checkbox label="Resmî Gazete İlanları" checked={resmiGazete} onChange={checked => setResmiGazete(checked)} />
                                <Checkbox label="TMSF Şirket Listesi" checked={tmsfListesi} onChange={checked => setTmsfListesi(checked)} />
                                <Checkbox label="Açık Kaynak Araştırması" checked={acikKaynak} onChange={checked => setAcikKaynak(checked)} />
                                <Checkbox label="Kurum İçi Geçmiş Kaydı" checked={kurumIci} onChange={checked => setKurumIci(checked)} />
                            </div>
                        </div>

                        {/* Structured Claim Block */}
                        <div className="space-y-3">
                            <div className="text-xs font-semibold leading-5 text-slate-700 mb-1.5">2. Yapılandırılmış İddia & Bulgu Kaydı (KVKK Uyumlu)</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs items-start">
                                <div>
                                    <CustomSelect label="İddia Türü"
                                        options={[
                                            { value: 'KARAPARA', label: 'Kara Para Aklama İddiası' },
                                            { value: 'MUVAZAA', label: 'Muvazaalı İşlem / Konut Devri' },
                                            { value: 'VERGI', label: 'Vergi Kaçakçılığı' },
                                            { value: 'DOLANDIRICILIK', label: 'Dolandırıcılık / Emniyeti Suistimal' },
                                            { value: 'TEROR', label: 'Terörün Finansmanı' },
                                        ]}
                                        value={iddiaTuru}
                                        onChange={val => setIddiaTuru(val as string)}
                                    />
                                </div>

                                <div>
                                    <CustomSelect label="İddia Aşaması"
                                        options={[
                                            { value: 'HABER_IDDIA', label: 'Haber / Basın İddiası' },
                                            { value: 'SORUSTURMA', label: 'Savcılık Soruşturması' },
                                            { value: 'DAVA', label: 'Devam Eden Mahkeme Davası' },
                                            { value: 'KESINLESMIS_KARAR', label: 'Kesinleşmiş Mahkeme Kararı' },
                                        ]}
                                        value={iddiaAsamasi}
                                        onChange={val => setIddiaAsamasi(val as string)}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs items-start">
                                <FormInput
                                    label="Kaynak Adı & Belge Numarası"
                                    value={kaynakAd}
                                    onChange={e => setKaynakAd(e.target.value)}
                                />
                                <FormInput
                                    label="Kaynak Bağlantısı"
                                    helperText="Metin olarak saklanır"
                                    value={kaynakBaglantisi}
                                    onChange={e => setKaynakBaglantisi(e.target.value)}
                                    inputClassName="tabular-nums"
                                />
                            </div>
                        </div>

                        {/* Decision Block */}
                        <div>
                            <div className="text-xs font-bold text-slate-900 mb-2">3. Uyum Görevlisi Kararı (İnsan Kararı Zorunludur)</div>
                            <div className="flex flex-wrap gap-3 mb-3">
                                <Button
                                    type="button"
                                    variant={karar === 'ISLEME_DEVAM' ? 'success' : 'secondary'}
                                    size="md"
                                    onClick={() => setKarar('ISLEME_DEVAM')}
                                    className="flex-1 whitespace-nowrap"
                                >
                                    ✓ İşleme Devam
                                </Button>
                                <Button
                                    type="button"
                                    variant={karar === 'SARTLI_DEVAM' ? 'warning' : 'secondary'}
                                    size="md"
                                    onClick={() => setKarar('SARTLI_DEVAM')}
                                    className="flex-1 whitespace-nowrap"
                                >
                                    ! Şartlı Devam (Ek Belge / Üst Onay)
                                </Button>
                                <Button
                                    type="button"
                                    variant={karar === 'ISLEMI_REDDET_SIB' ? 'danger' : 'secondary'}
                                    size="md"
                                    onClick={() => setKarar('ISLEMI_REDDET_SIB')}
                                    className="flex-1 whitespace-nowrap"
                                >
                                    ✕ İşlemi Reddet & ŞİB&apos;e Al
                                </Button>
                            </div>

                            <FormTextarea
                                label="Karar Gerekçesi"
                                required
                                rows={3}
                                placeholder="Kararın hukuki ve operasyonel dayanaklarını, incelenen belgeleri detaylı yazın..."
                                value={kararGerekcesi}
                                onChange={e => setKararGerekcesi(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}

            {/* EDD Üst Onay Modalı */}
            {selectedEddForApproval && (
                <Modal
                    isOpen={!!selectedEddForApproval}
                    onClose={() => setSelectedEddForApproval(null)}
                    title="Üst Onay Kararı"
                altBaslik={selectedEddForApproval.musteriAd || selectedEddForApproval.musteriId}
                    size="md"
                    footer={
                        <ModalFooter onCancel={() => setSelectedEddForApproval(null)} submitText="Onayla" onSubmit={() => handleApproveEdd('ONAYLANDI')} loading={submitting}>
                            <Button variant="danger" disabled={submitting} onClick={() => handleApproveEdd('REDDEDILDI')}>İncelemeye İade Et</Button>
                        </ModalFooter>
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                            <div><strong>İnceleyen:</strong> {selectedEddForApproval.inceleyenUser}</div>
                            <div><strong>Karar:</strong> {selectedEddForApproval.karar}</div>
                            <div><strong>Gerekçe:</strong> {selectedEddForApproval.kararGerekcesi}</div>
                        </div>
                        <FormTextarea
                            label="Üst Onay / Red Notu"
                            rows={3}
                            placeholder="Onay veya iade gerekçenizi yazın..."
                            value={approvalNote}
                            onChange={(e) => setApprovalNote(e.target.value)}
                        />
                    </div>
                </Modal>
            )}

            {/* ConfirmModal */}
            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleConfirmSubmit}
                title="Kararı Onaya Gönder"
                message="Kararınız müşteri incelemesine kaydedilecek. Devam edilsin mi?"
                confirmText="Kararı Kaydet"
                variant="danger"
                isLoading={submitting}
            />
        </div>
    );
}


export default function EnhancedDueDiligencePage() {
    return (
        <EnhancedDueDiligencePageContent />
    );
}
