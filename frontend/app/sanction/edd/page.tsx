'use client';
import RequireRole from '@/components/auth/RequireRole';


import React, { useState } from 'react';
import StatCard from '@/components/ui/StatCard';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import PageHeader from '@/components/ui/PageHeader';
import Checkbox from '@/components/ui/Checkbox';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import CustomSelect from '@/components/ui/CustomSelect';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import MoneyText from '@/components/ui/MoneyText';
import ConfirmModal from '@/components/ConfirmModal';
import { ShieldAlert, FileText, CheckSquare, Upload, AlertOctagon, Send, FileCheck, Layers, Eye, UserCheck, ShieldCheck, Activity, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/audit-utils';
import { TERMS } from '@/lib/terminology';

import { useEffect } from 'react';
import { sanctionApi } from '@/lib/sanction-api';
import { useAuth } from '@/context/AuthContext';
import { checkRole } from '@/lib/auth-constants';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import Pagination from '@/components/ui/Pagination';
import useUrlTab from '@/hooks/useUrlTab';

function EnhancedDueDiligencePageContent() {
    const { showToast } = useToast();
    const { user, hasRole } = useAuth();
    const isComplianceManager = checkRole(hasRole, ['UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']);
    const [activeTab, setActiveTab] = useUrlTab(['edd', 'kyc'] as const, 'edd');
    const [searchTerm, setSearchTerm] = useState('');
    const [riskFilter, setRiskFilter] = useState<string[]>([]);
    const [selectedSignal, setSelectedSignal] = useState<any>(null);
    const [selectedEddForApproval, setSelectedEddForApproval] = useState<any>(null);
    const [approvalNote, setApprovalNote] = useState('');
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [signals, setSignals] = useState<any[]>([]);
    const [eddRecords, setEddRecords] = useState<any[]>([]);
    const [eddTotal, setEddTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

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
    const [kycSearch, setKycSearch] = useState('');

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
                sanctionApi.getSignals(undefined, { page, pageSize }),
                sanctionApi.getEDDRecords({ page: 1, pageSize: 100 })
            ]);
            const sigItems = sigData?.items || (Array.isArray(sigData) ? sigData : []);
            const eddItems = eddData?.items || (Array.isArray(eddData) ? eddData : []);
            setSignals(sigItems);
            setTotal(sigData?.total ?? sigItems.length ?? 0);
            setEddRecords(eddItems);
            setEddTotal(eddData?.total ?? eddItems.length ?? 0);
        } catch (e: any) {
            showToast(e?.message || 'EDD verileri yüklenemedi', 'error');
            setSignals([]);
            setEddRecords([]);
            setTotal(0);
            setEddTotal(0);
        } finally {
            setLoading(false);
        }
    };

    const handleApproveEdd = async (decision: 'ONAYLANDI' | 'REDDEDILDI') => {
        if (!selectedEddForApproval) return;
        setSubmitting(true);
        try {
            await sanctionApi.approveEDDRecord(selectedEddForApproval.id, decision, approvalNote.trim() || undefined);
            showToast(`EDD kararı ${decision === 'ONAYLANDI' ? 'onaylandı' : 'reddedildi'}.`, 'success');
            setSelectedEddForApproval(null);
            setApprovalNote('');
            await loadData();
        } catch (e: any) {
            showToast(e?.message || 'EDD üst onay kararı kaydedilemedi.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [page]);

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
                    ? `Portföy KYC risk skorları hesaplandı ve ${createdCount} yüksek riskli müşteri için otomatik EDD kaydı oluşturuldu.`
                    : 'Portföy KYC risk skorları güncellendi (yeni otomatik EDD gerektiren kayıt oluşmadı).',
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
            showToast('Karar gerekçesi yazılması zorunludur (MASAK & KVKK Uyum Şartı).', 'warning');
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
            showToast('Genişletilmiş Durum Tespiti (EDD) kararı veritabanına ve denetim izine kaydoldu.', 'success');
            await loadData();
            setIsConfirmOpen(false);
            setSelectedSignal(null);
        } catch (e: any) {
            showToast(e.message || 'EDD kaydı oluşturulurken hata oluştu', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const getRiskLevel = (s: any) => (s.riskPuani >= 85 ? 'Yüksek' : 'Orta');
    const filteredSignals = signals.filter((s: any) => {
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        const sebep = s.tetiklenmeSebebi || s.sebeb || '';
        const matchesSearch = !q ||
            (s.id && String(s.id).toLocaleLowerCase('tr-TR').includes(q)) ||
            (s.musteriAd && String(s.musteriAd).toLocaleLowerCase('tr-TR').includes(q)) ||
            (s.tcknVkn && String(s.tcknVkn).toLocaleLowerCase('tr-TR').includes(q)) ||
            (s.kuralAd && String(s.kuralAd).toLocaleLowerCase('tr-TR').includes(q)) ||
            String(sebep).toLocaleLowerCase('tr-TR').includes(q);
        const matchesRisk = riskFilter.length === 0 || riskFilter.includes(getRiskLevel(s));
        return matchesSearch && matchesRisk;
    });

    const openSignalsCount = signals.filter((s) => s.durum === 'ACIK').length;
    const pendingUpperApprovalCount = eddRecords.filter((e) => e.ustOnayDurumu === 'BEKLIYOR').length;
    const approvedEddCount = eddRecords.filter((e) => e.ustOnayDurumu === 'ONAYLANDI' || e.ustOnayDurumu === 'ONAY_GEREKMIYOR').length;
    const currentActorName = (user?.displayName || user?.username || '').trim().toLocaleLowerCase('tr-TR');

    return (
        <div className="space-y-6">
            <PageHeader title="Müşteri İncelemeleri" subtitle="Yüksek riskli müşteriler ve PEP kayıtları için detaylı araştırma ve EDD raporlama" />
            <div className="bg-gradient-to-r from-red-900 to-slate-900 text-white rounded-2xl p-6 shadow-md flex justify-between items-center">
                <div>
                    <h2 className="text-xl font-bold !text-white">Genişletilmiş Durum Tespiti (EDD) ve İtibar Riski Yönetimi</h2>
                    <p className="text-red-100 text-xs mt-1">İç Sinyaller ve Resmî Yapılandırılmış Kaynaklar Üzerinden Disiplinli Kayıt Altına Alma Ekranı</p>
                </div>
                <div className="px-4 py-2 bg-red-800/80 rounded-xl text-xs font-semibold border border-red-600/50">
                    EDD / KYK Uyum Kartı
                </div>
            </div>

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
                    title="Açık EDD İnceleme Sinyalleri"
                    value={openSignalsCount}
                    icon={ShieldAlert}
                    color="red"
                    infoTooltip="Sistem tarafından otomatik üretilmiş açık yüksek riskli iç sinyaller"
                    active={riskFilter.length === 1 && riskFilter[0] === 'Yüksek'}
                    onClick={() => setRiskFilter(riskFilter.length === 1 && riskFilter[0] === 'Yüksek' ? [] : ['Yüksek'])}
                />
                <StatCard
                    title="Toplam EDD Kaydı"
                    value={eddTotal}
                    icon={ShieldCheck}
                    color="emerald"
                    infoTooltip="Uyum görevlisi tarafından denetlenebilir biçimde kayıt altına alınan vakalar"
                    active={riskFilter.length === 0}
                    onClick={() => setRiskFilter([])}
                />
                <StatCard
                    title="Üst Onay Bekleyen Kararlar"
                    value={pendingUpperApprovalCount}
                    icon={AlertOctagon}
                    color="amber"
                    infoTooltip="Şartlı Devam veya İşlemi Reddet / ŞİB kararı verilmiş ve 4-göz üst onayında bekleyenler"
                />
                <StatCard
                    title="Onaylanan / Tamamlanan EDD"
                    value={approvedEddCount}
                    icon={UserCheck}
                    color="purple"
                    infoTooltip="Üst onaydan geçen veya doğrudan tamamlanan EDD kararları"
                />
            </div>

            <div className="space-y-4">
                <PageToolbar
                    searchPlaceholder="Müşteri veya sinyal ara..."
                    searchValue={searchTerm}
                    onSearchChange={setSearchTerm}
                    filters={
                        <DataFilterPanel
                            data={signals}
                            onClear={() => { setRiskFilter([]); setSearchTerm(''); }}
                            fields={[
                                {
                                    id: 'riskPuani',
                                    label: 'Risk Skoru',
                                    accessor: getRiskLevel,
                                    baseOptions: [
                                        { value: 'Yüksek', label: 'Yüksek' },
                                        { value: 'Orta', label: 'Orta' },
                                    ],
                                    value: riskFilter,
                                    onChange: setRiskFilter,
                                },
                            ]}
                        />
                    }
                />

                <DataTable
                    columns={[
                        {
                            key: 'id',
                            header: 'Sinyal Kodu',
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
                                    <div className="font-bold text-gray-900">{item.musteriAd || item.musteriId}</div>
                                    <div className="text-[11px] text-gray-500 tabular-nums">Kimlik/VKN: {item.tcknVkn || '-'}</div>
                                </div>
                            )
                        },
                        {
                            key: 'kuralAd',
                            header: 'Tetiklenen İç Sinyal Kuralı',
                            render: (item: any) => (
                                <div>
                                    <div className="font-semibold text-gray-800">{item.kuralAd}</div>
                                    <div className="text-[11px] text-red-700">{item.tetiklenmeSebebi || item.sebeb || '-'}</div>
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
                            header: 'İnceleme & EDD',
                            width: '160px',
                            align: 'center',
                            render: (item: any) => (
                                <Button size="sm" variant="danger" leftIcon={<ShieldAlert size={14} />} onClick={() => handleOpenEDD(item)}>
                                    EDD Kartını Aç
                                </Button>
                            )
                        }
                    ]}
                    data={filteredSignals}
                    loading={loading}
                    paginated={false}
                    searchTerm={searchTerm}
                    hasActiveFilters={riskFilter.length > 0}
                    onClearFilters={() => { setRiskFilter([]); setSearchTerm(''); }}
                    rowKey="id"
                />
                <Pagination
                    currentPage={page}
                    totalItems={total}
                    itemsPerPage={pageSize}
                    onPageChange={setPage}
                />
            </div>

            {/* Karara Bağlanan EDD Kayıtları & 4-Göz Üst Onay Akışı */}
            <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold text-slate-800">Kayıtlı EDD Kararları & Üst Onay Takibi ({eddRecords.length})</h3>
                <DataTable
                    loading={loading}
                    columns={[
                        {
                            key: 'musteriAd',
                            header: 'Müşteri / VKN',
                            render: (item: any) => (
                                <div>
                                    <div className="font-bold text-gray-900">{item.musteriAd || item.musteriId}</div>
                                    <div className="text-[11px] text-gray-500 tabular-nums">Kimlik/VKN: {item.tcknVkn || '-'}</div>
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
                                    {item.onaylayanUser && <div className="text-[11px] text-emerald-700"><strong>Onaylayan:</strong> {item.onaylayanUser}</div>}
                                </div>
                            )
                        },
                        {
                            key: 'ustOnayDurumu',
                            header: 'Üst Onay Durumu',
                            width: '150px',
                            render: (item: any) => <StatusBadge value={item.ustOnayDurumu || 'BEKLIYOR'} type="status" />
                        },
                        {
                            key: 'created_at',
                            header: 'Tarih',
                            width: '120px',
                            render: (item: any) => <DateDisplay date={item.created_at} />
                        },
                        {
                            key: 'actions',
                            header: 'Üst Onay',
                            width: '150px',
                            align: 'center',
                            render: (item: any) => {
                                const isSelf = String(item.inceleyenUser || '').trim().toLocaleLowerCase('tr-TR') === currentActorName;
                                if (!isComplianceManager || item.ustOnayDurumu !== 'BEKLIYOR') {
                                    return <span className="text-xs text-slate-400">-</span>;
                                }
                                if (isSelf) {
                                    return <span className="text-[11px] text-amber-700 font-medium">4-Göz Bekleniyor</span>;
                                }
                                return (
                                    <Button size="sm" variant="primary" onClick={() => { setSelectedEddForApproval(item); setApprovalNote(''); }}>
                                        Onayla / Reddet
                                    </Button>
                                );
                            }
                        }
                    ]}
                    data={eddRecords}
                    rowKey="id"
                />
            </div>
                </>
            )}

            {activeTab === 'kyc' && (
                <div className="space-y-5">
                    <Alert
                        variant="info"
                        title="Dinamik KYC/AML Müşteri Risk Skorlaması (Otomatik EDD Tetiklemeli)"
                        description="Yaptırım eşleşmesi, aktif MASAK ŞİB vakaları, itibar sinyalleri, FATF yüksek riskli ülke uyruğu, tüzel sözleşme hacmi ve hızlı devir/cayma örüntüleri üzerinden her müşteri için 0–100 KYC/AML skoru hesaplanır. Skoru 75 ve üzeri olan müşteriler için otomatik EDD inceleme sinyali üretilir."
                    />

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <StatCard title="Skorlanan Müşteri" value={kycSummary.total} icon={UserCheck} color="blue" />
                        <StatCard title="Yüksek Risk (EDD Zorunlu)" value={kycSummary.yuksek} icon={ShieldAlert} color="red" />
                        <StatCard title="Orta Risk" value={kycSummary.orta} icon={AlertOctagon} color="amber" />
                        <StatCard title="Düşük Risk" value={kycSummary.dusuk} icon={ShieldCheck} color="emerald" />
                    </div>

                    <PageToolbar
                        searchPlaceholder="Müşteri adı, uyruk veya risk faktörü ara..."
                        searchValue={kycSearch}
                        onSearchChange={setKycSearch}
                        onRefresh={loadKycScores}
                        rightActions={
                            <Button
                                variant="primary"
                                isLoading={kycEvaluating}
                                leftIcon={<RefreshCw size={16} />}
                                onClick={handleEvaluateAllKyc}
                            >
                                Portföy KYC Risk Skorlarını Hesapla & Otomatik EDD Üret
                            </Button>
                        }
                    />

                    <DataTable
                        loading={kycLoading}
                        data={kycItems.filter((item) => {
                            const q = kycSearch.trim().toLocaleLowerCase('tr-TR');
                            if (!q) return true;
                            return (
                                String(item.musteriAd || '').toLocaleLowerCase('tr-TR').includes(q) ||
                                String(item.uyruk || '').toLocaleLowerCase('tr-TR').includes(q) ||
                                (item.factors || []).some((f: string) => f.toLocaleLowerCase('tr-TR').includes(q))
                            );
                        })}
                        rowKey="musteriId"
                        searchTerm={kycSearch}
                        onClearFilters={() => setKycSearch('')}
                        columns={[
                            {
                                key: 'musteriAd',
                                header: 'Müşteri Ad Soyad',
                                sortable: true,
                                render: (item: any) => (
                                    <div>
                                        <div className="font-bold text-slate-900">{item.musteriAd}</div>
                                        <div className="text-[11px] text-slate-500 tabular-nums">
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
                                        value={item.riskTier === 'YUKSEK' ? 'Yüksek' : item.riskTier === 'ORTA' ? 'Orta' : 'Düşük'}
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
                                header: 'EDD Durumu',
                                width: '140px',
                                align: 'center',
                                render: (item: any) => (
                                    <Badge variant={item.eddTriggered ? 'danger' : item.eddRequired ? 'warning' : 'gray'} size="sm">
                                        {item.eddTriggered ? 'EDD Kuyruğunda' : item.eddRequired ? 'EDD Gerekli' : 'Standart Takip'}
                                    </Badge>
                                )
                            }
                        ]}
                    />
                </div>
            )}

            {/* Modal: EDD Workspace */}
            {selectedSignal && (
                <Modal
                    isOpen={!!selectedSignal}
                    onClose={() => setSelectedSignal(null)}
                    title={`Genişletilmiş Durum Tespiti (EDD) İnceleme Kartı - ${selectedSignal.musteriAd}`}
                    size="xl"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button variant="secondary" onClick={() => setSelectedSignal(null)}>İptal</Button>
                            <Button variant="danger" leftIcon={<Send size={16} />} onClick={handleSaveEDD}>
                                EDD Kararını Kaydet & Onaya Gönder
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-6 text-sm text-gray-700">
                        {/* Upper Block */}
                        <div className="p-4 bg-red-50 border border-red-200 rounded-xl grid grid-cols-2 gap-3 text-xs">
                            <div><strong>Müşteri Künyesi:</strong> {selectedSignal.musteriAd} ({selectedSignal.tcknVkn})</div>
                            <div><strong>Talep Edilen İşlem:</strong> {selectedSignal.islemTuru}</div>
                            <div><strong>Tetikleyen Sinyal:</strong> {selectedSignal.kuralAd}</div>
                            <div><strong>Risk Puanı:</strong> <span className="font-bold text-red-700">%{selectedSignal.riskPuani} ({selectedSignal.onemDuzeyi})</span></div>
                        </div>

                        {/* Checklist Block */}
                        <div>
                            <div className="text-xs font-bold text-gray-900 mb-2">1. Resmî Araştırma Kontrol Listesi (Checklist)</div>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 bg-gray-50 p-3 rounded-xl text-xs border border-gray-200">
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
                            <div className="grid grid-cols-2 gap-3 text-xs items-start">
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

                            <div className="grid grid-cols-2 gap-3 text-xs items-start">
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
                            <div className="text-xs font-bold text-gray-900 mb-2">3. Uyum Görevlisi Kararı (İnsan Kararı Zorunludur)</div>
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
                                placeholder="Kararın hukuki ve operasyonel dayanaklarını, incelenen belgeleri detaylı yazınız..."
                                value={kararGerekcesi}
                                onChange={e => setKararGerekcesi(e.target.value)}
                            />
                        </div>
                    </div>
                </Modal>
            )}

            {/* EDD Üst Onay Modalı (4-Göz İlkesi) */}
            {selectedEddForApproval && (
                <Modal
                    isOpen={!!selectedEddForApproval}
                    onClose={() => setSelectedEddForApproval(null)}
                    title={`EDD Üst Onay Kararı - ${selectedEddForApproval.musteriAd || selectedEddForApproval.musteriId}`}
                    size="md"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button variant="secondary" disabled={submitting} onClick={() => handleApproveEdd('REDDEDILDI')}>
                                Reddet (İncelemeye İade Et)
                            </Button>
                            <Button variant="primary" disabled={submitting} onClick={() => handleApproveEdd('ONAYLANDI')}>
                                {submitting ? 'Kaydediliyor...' : 'Üst Onay Ver'}
                            </Button>
                        </div>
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
                            placeholder="Onay veya iade gerekçenizi yazınız..."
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
                title="EDD Kararını Onaya Gönder"
                message="Genişletilmiş Durum Tespiti kararınız denetim izine yazılarak saklanacaktır. Devam etmek istiyor musunuz?"
                confirmText="Evet, Kararı Kaydet"
                variant="danger"
                isLoading={submitting}
            />
        </div>
    );
}


export default function EnhancedDueDiligencePage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <EnhancedDueDiligencePageContent />
        </RequireRole>
    );
}
