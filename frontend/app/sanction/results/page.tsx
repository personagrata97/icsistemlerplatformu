'use client';
import PageHeader from '@/components/ui/PageHeader';
import FormTextarea from '@/components/ui/FormTextarea';
import RequireRole from '@/components/auth/RequireRole';


import { useState, useEffect } from 'react';
import PageToolbar from '@/components/ui/PageToolbar';
import EmptyState from '@/components/ui/EmptyState';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import StatCard from '@/components/ui/StatCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import CustomSelect from '@/components/ui/CustomSelect';
import MoneyText from '@/components/ui/MoneyText';
import Alert from '@/components/ui/Alert';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { ShieldAlert, CheckCircle, XCircle, AlertOctagon, Calendar, ShieldCheck, Activity, RotateCcw } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import { sanctionApi } from '@/lib/sanction-api';
import { formatDate } from '@/lib/audit-utils';
import Pagination from '@/components/ui/Pagination';
import { useAuth } from '@/context/AuthContext';
import { checkRole } from '@/lib/auth-constants';
import useUrlTab from '@/hooks/useUrlTab';

function SanctionResultsPageContent() {
    const { showToast } = useToast();
    const { hasRole } = useAuth();
    const isComplianceManager = checkRole(hasRole, ['UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']);

    const [activeTab, setActiveTab] = useUrlTab(['matches', 'masak', 'whitelist'] as const, 'matches');
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [selectedMatch, setSelectedMatch] = useState<any>(null);
    const [reason, setReason] = useState('');
    const [matches, setMatches] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);

    // MASAK ŞİB Kuyruğu state
    const [masakLoading, setMasakLoading] = useState(false);
    const [masakScanning, setMasakScanning] = useState(false);
    const [masakCases, setMasakCases] = useState<any[]>([]);
    const [masakTotal, setMasakTotal] = useState(0);
    const [masakPage, setMasakPage] = useState(1);
    const [masakSearch, setMasakSearch] = useState('');
    const [masakStatusFilter, setMasakStatusFilter] = useState<string[]>([]);
    const [selectedMasakCase, setSelectedMasakCase] = useState<any>(null);
    const [masakDecisionStatus, setMasakDecisionStatus] = useState<'MASAK_Bildirildi' | 'Kapatildi_Suphesiz' | 'İncelemede'>('MASAK_Bildirildi');
    const [masakReason, setMasakReason] = useState('');

    // Beyaz Liste state
    const [whitelistLoading, setWhitelistLoading] = useState(false);
    const [whitelistItems, setWhitelistItems] = useState<any[]>([]);
    const [whitelistTotal, setWhitelistTotal] = useState(0);
    const [whitelistPage, setWhitelistPage] = useState(1);
    const [selectedWhitelistItem, setSelectedWhitelistItem] = useState<any>(null);
    const [reopenReason, setReopenReason] = useState('');

    const loadData = async () => {
        setLoading(true);
        try {
            const apiStatus = statusFilter.length === 1 ? statusFilter[0] : 'ALL';
            const data = await sanctionApi.getMatches({ search: searchTerm, status: apiStatus, page, pageSize });
            const items = data?.items || (Array.isArray(data) ? data : []);
            setTotal(data?.total || items.length || 0);
            setMatches(items.map((m: any) => ({
                id: m.id,
                musteriAd: m.musteriAd || m.musteri?.ad_soyad || 'Müşteri Kaydı',
                tckn: m.tckn || (m.musteri?.tckn ? `***${String(m.musteri.tckn).slice(-4)}` : '-'),
                liste: m.liste || m.entity?.list?.ad || 'MASAK / OFAC Listesi',
                skor: m.skor ?? 0,
                eslesmeTuru: m.eslesmeTuru || 'BULANIK',
                durum: m.durum || 'ACIK',
                tarih: m.tarih || (m.created_at ? new Date(m.created_at).toISOString().split('T')[0] : formatDate(new Date()))
            })));
        } catch (e: any) {
            showToast(e?.message || 'Eşleşmeler yüklenirken hata oluştu', 'error');
            setMatches([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    };

    const loadMasakCases = async () => {
        setMasakLoading(true);
        try {
            const apiStatus = masakStatusFilter.length === 1 ? masakStatusFilter[0] : 'ALL';
            const res = await sanctionApi.getMasakCases({ status: apiStatus, search: masakSearch, page: masakPage, pageSize: 10 });
            const items = res?.items || (Array.isArray(res) ? res : []);
            const filtered = masakStatusFilter.length > 1
                ? items.filter((item: any) => masakStatusFilter.includes(item.status))
                : items;
            setMasakCases(filtered);
            setMasakTotal(masakStatusFilter.length > 1 ? filtered.length : (res?.total ?? filtered.length ?? 0));
        } catch (e: any) {
            showToast(e?.message || 'MASAK ŞİB kuyruğu yüklenemedi.', 'error');
            setMasakCases([]);
            setMasakTotal(0);
        } finally {
            setMasakLoading(false);
        }
    };

    const loadWhitelist = async () => {
        setWhitelistLoading(true);
        try {
            const res = await sanctionApi.getWhitelist({ page: whitelistPage, pageSize: 10 });
            const items = res?.items || (Array.isArray(res) ? res : []);
            setWhitelistItems(items);
            setWhitelistTotal(res?.total ?? items.length ?? 0);
        } catch (e: any) {
            showToast(e?.message || 'Beyaz liste kayıtları alınamadı.', 'error');
            setWhitelistItems([]);
            setWhitelistTotal(0);
        } finally {
            setWhitelistLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [searchTerm, statusFilter, page]);

    useEffect(() => {
        if (activeTab === 'masak') loadMasakCases();
    }, [activeTab, masakPage, masakSearch, masakStatusFilter]);

    useEffect(() => {
        if (activeTab === 'whitelist') loadWhitelist();
    }, [activeTab, whitelistPage]);

    useEffect(() => {
        setPage(1);
    }, [searchTerm, statusFilter]);

    const handleRunMasakScan = async () => {
        setMasakScanning(true);
        try {
            const res = await sanctionApi.runMasakScan();
            showToast(
                `5 senaryolu MASAK taraması tamamlandı: ${res?.tespit_edilen_supheli_islem_sayisi ?? 0} sinyal, ${res?.yeni_vaka_sayisi ?? 0} yeni ŞİB vakası.`,
                (res?.yeni_vaka_sayisi ?? 0) > 0 ? 'warning' : 'success'
            );
            await loadMasakCases();
        } catch (e: any) {
            showToast(e?.message || 'MASAK taraması başarısız oldu.', 'error');
        } finally {
            setMasakScanning(false);
        }
    };

    const handleMasakDecision = async () => {
        if (!selectedMasakCase) return;
        if (!masakReason.trim()) {
            showToast('MASAK ŞİB karar gerekçesi zorunludur.', 'warning');
            return;
        }
        try {
            await sanctionApi.updateMasakCaseStatus(selectedMasakCase.id, masakDecisionStatus, masakReason.trim());
            showToast('MASAK ŞİB vaka durumu güncellendi ve denetim izine mühürlendi.', 'success');
            setSelectedMasakCase(null);
            setMasakReason('');
            await loadMasakCases();
        } catch (e: any) {
            showToast(e?.message || 'MASAK kararı kaydedilemedi.', 'error');
        }
    };

    const handleReopenWhitelist = async () => {
        if (!selectedWhitelistItem) return;
        if (!reopenReason.trim()) {
            showToast('Beyaz liste muafiyetini kaldırmak için gerekçe yazılması zorunludur.', 'warning');
            return;
        }
        try {
            await sanctionApi.reopenWhitelist(selectedWhitelistItem.id, reopenReason.trim());
            showToast('Kayıt beyaz listeden çıkarıldı ve yeniden incelemeye alındı.', 'success');
            setSelectedWhitelistItem(null);
            setReopenReason('');
            await Promise.all([loadWhitelist(), loadData()]);
        } catch (e: any) {
            showToast(e?.message || 'Muafiyet kaldırılamadı.', 'error');
        }
    };

    const handleDecide = async (status: 'YANLIS_ESLESME' | 'DOGRULANDI') => {
        if (!selectedMatch) return;
        if (!reason.trim()) {
            showToast('Karar gerekçesi yazılması zorunludur.', 'warning');
            return;
        }
        try {
            await sanctionApi.decideMatch(selectedMatch.id, status, reason.trim());
            showToast(
                `Karar başarıyla kaydedildi: ${status === 'DOGRULANDI' ? 'Eşleşme Doğrulandı (Malvarlığı Dondurma Süreci Başlatıldı)' : 'Yanlış Eşleşme Olarak Kapatıldı'}`,
                status === 'DOGRULANDI' ? 'error' : 'success'
            );
            setSelectedMatch(null);
            setReason('');
            loadData();
        } catch (e: any) {
            showToast(e?.message || 'Karar kaydedilemedi', 'error');
        }
    };

    const filteredMatches = matches.filter(m => {
        if (statusFilter.length > 0 && !statusFilter.includes(m.durum)) return false;
        const q = searchTerm.toLocaleLowerCase('tr-TR');
        if (q && !(m.musteriAd || '').toLocaleLowerCase('tr-TR').includes(q)) return false;
        return true;
    });

    const handleCreateFinding = async (item: any) => {
        try {
            await sanctionApi.createFindingFromMatch(item.id);
            showToast('Uyum eksikliği kaydı oluşturuldu ve Teftiş Kuruluna bildirim iletildi.', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Uyum kaydı oluşturulurken hata oluştu.', 'error');
        }
    };

    const handleClearAll = () => {
        setSearchTerm('');
        setStatusFilter([]);
    };

    const eslesmeTuruLabel = (t?: string) => {
        if (t === 'KIMLIK') return 'Kimlik (TCKN/Pasaport)';
        if (t === 'TAM') return 'Tam Ad';
        if (t === 'TAKMA_AD') return 'Takma Ad';
        if (t === 'FONETIK') return 'Fonetik / Transliterasyon';
        return 'Bulanık';
    };

    const overdueMasakCount = masakCases.filter((c) => c.slaStatus === 'GECIKTI').length;
    const criticalMasakCount = masakCases.filter((c) => c.slaStatus === 'KRITIK').length;

    return (
        <div className="space-y-6">
            <PageHeader title="Tarama Sonuçları" subtitle="Yaptırım çakışmaları, 5 senaryolu MASAK Şüpheli İşlem Bildirimi kuyruğu ve denetim izli yanlış pozitif muafiyetleri" />

            <SegmentedTabs
                activeTab={activeTab}
                onChange={(id) => setActiveTab(id as 'matches' | 'masak' | 'whitelist')}
                tabs={[
                    { id: 'matches', label: 'Yaptırım Eşleşmeleri', icon: ShieldAlert, count: total },
                    { id: 'masak', label: 'Şüpheli İşlem Bildirimleri', icon: Activity, count: masakTotal || undefined },
                    { id: 'whitelist', label: 'Beyaz Liste', icon: ShieldCheck, count: whitelistTotal || undefined },
                ]}
            />

            {activeTab === 'matches' && (
                <>
                    <PageToolbar
                        searchPlaceholder="Müşteri adına göre ara..."
                        searchValue={searchTerm}
                        onSearchChange={setSearchTerm}
                        onRefresh={loadData}
                        filters={
                            <DataFilterPanel
                                data={matches}
                                onClear={handleClearAll}
                                fields={[
                                    {
                                        id: 'durum',
                                        label: 'Karar Durumu',
                                        accessor: 'durum',
                                        value: statusFilter,
                                        onChange: setStatusFilter,
                                        labelMap: {
                                            ACIK: 'Kritik Uyarular',
                                            INCELEMEDE: 'İncelemedekiler',
                                            YANLIS_ESLESME: 'Yanlış Eşleşme (Kapatılan)',
                                            DOGRULANDI: 'Doğrulandı (Dondurulan)',
                                        },
                                    },
                                ]}
                            />
                        }
                    />

                    <DataTable
                        columns={[
                            { key: 'musteriAd', header: 'Müşteri Ad Soyad', sortable: true },
                            { key: 'tckn', header: 'TCKN / Kimlik', width: '120px' },
                            { key: 'liste', header: 'Tespit Edilen Yaptırım Listesi' },
                            {
                                key: 'eslesmeTuru',
                                header: 'Eşleşme Türü',
                                width: '175px',
                                render: (item: any) => (
                                    <Badge variant={item.eslesmeTuru === 'KIMLIK' ? 'danger' : item.eslesmeTuru === 'FONETIK' ? 'warning' : 'info'} size="sm">
                                        {eslesmeTuruLabel(item.eslesmeTuru)}
                                    </Badge>
                                )
                            },
                            {
                                key: 'skor',
                                header: 'Skor',
                                width: '110px',
                                render: (item: any) => (
                                    <StatusBadge value={item.skor >= 95 ? 'KRİTİK' : 'ORTA'} type="risk" />
                                )
                            },
                            {
                                key: 'durum',
                                header: 'Durum',
                                width: '140px',
                                render: (item: any) => (
                                    <StatusBadge
                                        value={
                                            item.durum === 'ACIK'
                                                ? 'Kritik'
                                                : item.durum === 'DOGRULANDI'
                                                    ? 'Doğrulandı'
                                                    : item.durum === 'INCELEMEDE'
                                                        ? 'İnceleniyor'
                                                        : 'Yanlış Eşleşme'
                                        }
                                        type={item.durum === 'ACIK' || item.durum === 'DOGRULANDI' ? 'risk' : 'status'}
                                    />
                                )
                            },
                            {
                                key: 'tarih',
                                header: 'Tarih',
                                width: '120px',
                                render: (item: any) => (
                                    <div className="flex items-center gap-1.5 text-xs text-gray-600 tabular-nums">
                                        <Calendar size={13} className="text-gray-400" />
                                        <span>{formatDate(item.tarih)}</span>
                                    </div>
                                )
                            },
                            {
                                key: 'actions',
                                header: 'İşlemler',
                                width: '180px',
                                align: 'center',
                                render: (item: any) => (
                                    <div className="flex gap-2 justify-center">
                                        {(item.durum === 'ACIK' || item.durum === 'INCELEMEDE') && (
                                            <Button size="sm" variant="secondary" onClick={() => setSelectedMatch(item)}>İncele & Karar</Button>
                                        )}
                                        {item.durum === 'DOGRULANDI' && (
                                            <Button size="sm" variant="danger" onClick={() => handleCreateFinding(item)}>Uyum Kaydı Aç</Button>
                                        )}
                                        {item.durum !== 'ACIK' && item.durum !== 'INCELEMEDE' && item.durum !== 'DOGRULANDI' && (
                                            <span className="text-xs text-gray-500">İşlem Yok</span>
                                        )}
                                    </div>
                                )
                            }
                        ]}
                        data={filteredMatches}
                        loading={loading}
                        paginated={false}
                        searchTerm={searchTerm}
                        onClearFilters={handleClearAll}
                        rowKey="id"
                    />
                    <Pagination
                        currentPage={page}
                        totalItems={total}
                        itemsPerPage={pageSize}
                        onPageChange={setPage}
                    />
                </>
            )}

            {activeTab === 'masak' && (
                <div className="space-y-4">
                    <Alert
                        variant={overdueMasakCount > 0 ? 'error' : 'info'}
                        title="5549 Sayılı Kanun — 10 İş Günü MASAK ŞİB Bildirim Süresi"
                        description="Şüpheli işlemler öğrenildiği tarihten itibaren en geç 10 iş günü içinde MASAK'a (EMİS) bildirilmelidir. Sistem 5 TFŞ senaryosunu (Smurfing, 3. Şahıs/Doğrulanmamış IBAN, Kısa Döngü Devir/Erken Cayma, Yüksek Nakit, FATF Riskli Uyruk) otomatik tarar."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard
                            title="Toplam MASAK ŞİB Vakası"
                            value={masakTotal}
                            color="blue"
                            icon={Activity}
                            active={masakStatusFilter.length === 0}
                            onClick={() => { setMasakStatusFilter([]); setMasakPage(1); }}
                        />
                        <StatCard title="SLA Kritik (<= 2 İş Günü)" value={criticalMasakCount} color="amber" icon={AlertOctagon} />
                        <StatCard title="SLA Gecikmiş" value={overdueMasakCount} color="red" icon={ShieldAlert} />
                    </div>

                    <PageToolbar
                        searchPlaceholder="Müşteri, takip kodu veya senaryo ara..."
                        searchValue={masakSearch}
                        onSearchChange={(val) => { setMasakSearch(val); setMasakPage(1); }}
                        onRefresh={loadMasakCases}
                        filters={
                            <DataFilterPanel
                                data={masakCases}
                                onClear={() => { setMasakSearch(''); setMasakStatusFilter([]); setMasakPage(1); }}
                                fields={[
                                    {
                                        id: 'status',
                                        label: 'Vaka Durumu',
                                        accessor: 'status',
                                        value: masakStatusFilter,
                                        onChange: (val) => { setMasakStatusFilter(val); setMasakPage(1); },
                                        baseOptions: [
                                            { value: 'İncelemede', label: 'İncelemede' },
                                            { value: 'MASAK_Bildirildi', label: 'MASAK Bildirildi' },
                                            { value: 'Kapatildi_Suphesiz', label: 'Şüphesiz Kapatıldı' },
                                        ],
                                        labelMap: {
                                            'İncelemede': 'İncelemede',
                                            'MASAK_Bildirildi': 'MASAK Bildirildi',
                                            'Kapatildi_Suphesiz': 'Şüphesiz Kapatıldı',
                                        },
                                    },
                                ]}
                            />
                        }
                        rightActions={
                            <Button variant="primary" isLoading={masakScanning} leftIcon={<Activity size={16} />} onClick={handleRunMasakScan}>
                                5 Senaryolu MASAK Taraması Çalıştır
                            </Button>
                        }
                    />

                    <DataTable
                        loading={masakLoading}
                        paginated={false}
                        data={masakCases}
                        rowKey="id"
                        searchTerm={masakSearch}
                        onClearFilters={() => { setMasakSearch(''); setMasakStatusFilter([]); setMasakPage(1); }}
                        columns={[
                            { key: 'trackingCode', header: 'Takip Kodu', width: '140px' },
                            { key: 'customerName', header: 'Müşteri', sortable: true },
                            { key: 'transactionType', header: 'Senaryo Kodu', width: '180px' },
                            {
                                key: 'amount',
                                header: 'Tutar',
                                align: 'right',
                                width: '140px',
                                render: (item: any) => <MoneyText value={item.amount || 0} />
                            },
                            {
                                key: 'slaStatus',
                                header: '10 İş Günü SLA',
                                width: '160px',
                                render: (item: any) => (
                                    <div className="space-y-0.5">
                                        <Badge
                                            variant={item.slaStatus === 'GECIKTI' ? 'danger' : item.slaStatus === 'KRITIK' ? 'warning' : item.slaStatus === 'TAMAMLANDI' ? 'success' : 'info'}
                                            size="sm"
                                        >
                                            {item.slaStatus === 'TAMAMLANDI'
                                                ? 'SLA Kapandı'
                                                : item.remainingBusinessDays < 0
                                                    ? `${Math.abs(item.remainingBusinessDays)} İş Günü Gecikti`
                                                    : `${item.remainingBusinessDays} İş Günü Kaldı`}
                                        </Badge>
                                        <div className="text-[11px] text-slate-500 tabular-nums">Son: {item.slaDeadline || '-'}</div>
                                    </div>
                                )
                            },
                            {
                                key: 'status',
                                header: 'Durum',
                                width: '145px',
                                render: (item: any) => <StatusBadge value={item.status} type="status" />
                            },
                            {
                                key: 'actions',
                                header: 'Karar',
                                width: '130px',
                                align: 'center',
                                render: (item: any) => (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => {
                                            setSelectedMasakCase(item);
                                            setMasakDecisionStatus(item.status === 'MASAK_Bildirildi' ? 'MASAK_Bildirildi' : 'MASAK_Bildirildi');
                                            setMasakReason('');
                                        }}
                                    >
                                        Karar Ver
                                    </Button>
                                )
                            }
                        ]}
                    />
                    <Pagination
                        currentPage={masakPage}
                        totalItems={masakTotal}
                        itemsPerPage={10}
                        onPageChange={setMasakPage}
                    />
                </div>
            )}

            {activeTab === 'whitelist' && (
                <div className="space-y-4">
                    <Alert
                        variant="info"
                        title="Denetim İzli Beyaz Liste (False-Positive Muafiyeti)"
                        description="Yanlış eşleşme olarak mühürlenen müşteri-liste çiftleri liste kaydı güncellenmediği sürece yeniden alarm üretmez. Yalnızca Uyum Yöneticisi gerekçeli şekilde muafiyeti kaldırabilir."
                    />
                    <DataTable
                        loading={whitelistLoading}
                        paginated={false}
                        data={whitelistItems}
                        rowKey="id"
                        columns={[
                            { key: 'musteriAd', header: 'Müşteri Ad Soyad', sortable: true },
                            { key: 'entityAd', header: 'Liste Kaydı' },
                            { key: 'liste', header: 'Yaptırım Listesi' },
                            {
                                key: 'skor',
                                header: 'Skor',
                                width: '90px',
                                align: 'center',
                                render: (item: any) => <Badge variant="gray" size="sm">%{item.skor}</Badge>
                            },
                            { key: 'karariVeren', header: 'Muafiyet Onaylayan', width: '150px' },
                            { key: 'kararTarihi', header: 'Karar Tarihi', width: '115px' },
                            { key: 'gerekce', header: 'Muafiyet Gerekçesi' },
                            {
                                key: 'actions',
                                header: 'İşlem',
                                width: '150px',
                                align: 'center',
                                render: (item: any) => isComplianceManager ? (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        leftIcon={<RotateCcw size={14} />}
                                        onClick={() => { setSelectedWhitelistItem(item); setReopenReason(''); }}
                                    >
                                        Muafiyeti Kaldır
                                    </Button>
                                ) : (
                                    <span className="text-xs text-slate-400">Yönetici Yetkisi</span>
                                )
                            }
                        ]}
                    />
                    <Pagination
                        currentPage={whitelistPage}
                        totalItems={whitelistTotal}
                        itemsPerPage={10}
                        onPageChange={setWhitelistPage}
                    />
                </div>
            )}

            {selectedMasakCase && (
                <Modal
                    isOpen={!!selectedMasakCase}
                    onClose={() => setSelectedMasakCase(null)}
                    title={`MASAK ŞİB Değerlendirme - ${selectedMasakCase.trackingCode}`}
                    size="md"
                    footer={
                        <div className="flex justify-end gap-2 w-full">
                            <Button variant="secondary" onClick={() => setSelectedMasakCase(null)}>İptal</Button>
                            <Button variant="primary" onClick={handleMasakDecision}>Kararı Kaydet</Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                            <div><strong>Müşteri:</strong> {selectedMasakCase.customerName}</div>
                            <div><strong>Senaryo:</strong> {selectedMasakCase.transactionType}</div>
                            <div><strong>Açıklama:</strong> {selectedMasakCase.description}</div>
                        </div>
                        <CustomSelect
                            label="Yeni Vaka Durumu"
                            value={masakDecisionStatus}
                            onChange={(val) => setMasakDecisionStatus(val as any)}
                            options={[
                                { value: 'MASAK_Bildirildi', label: 'MASAK Bildirimi Yapıldı (ŞİB Gönderildi)' },
                                { value: 'Kapatildi_Suphesiz', label: 'Şüphe Bulunamadı (Kapat)' },
                                { value: 'İncelemede', label: 'İncelemede Tut' },
                            ]}
                        />
                        <FormTextarea
                            label="Karar ve EMİS Referans Gerekçesi"
                            required
                            rows={3}
                            placeholder="MASAK ŞİB referans numarası veya şüphesiz kapatma gerekçesini giriniz..."
                            value={masakReason}
                            onChange={(e) => setMasakReason(e.target.value)}
                        />
                    </div>
                </Modal>
            )}

            {selectedWhitelistItem && (
                <Modal
                    isOpen={!!selectedWhitelistItem}
                    onClose={() => setSelectedWhitelistItem(null)}
                    title={`Beyaz Liste Muafiyetini Kaldır - ${selectedWhitelistItem.musteriAd}`}
                    size="md"
                    footer={
                        <div className="flex justify-end gap-2 w-full">
                            <Button variant="secondary" onClick={() => setSelectedWhitelistItem(null)}>İptal</Button>
                            <Button variant="danger" onClick={handleReopenWhitelist}>Muafiyeti Kaldır & İncelemeye Al</Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <Alert
                            variant="warning"
                            title="Denetim İzi Kaydı"
                            description="Bu işlem sonrasında müşteri-liste eşleşmesi yeniden 'İncelemede' kuyruğuna düşecek ve WORM denetim izine işlenecektir."
                        />
                        <FormTextarea
                            label="Muafiyet Kaldırma Gerekçesi"
                            required
                            rows={3}
                            placeholder="Yeni istihbarat veya kimlik bilgisini yazınız..."
                            value={reopenReason}
                            onChange={(e) => setReopenReason(e.target.value)}
                        />
                    </div>
                </Modal>
            )}

            {selectedMatch && (
                <Modal
                    isOpen={!!selectedMatch}
                    onClose={() => setSelectedMatch(null)}
                    title={`Yaptırım Eşleşme Karar Ekranı - ${selectedMatch.musteriAd}`}
                    size="md"
                    footer={
                        <div className="flex justify-between w-full">
                            <Button variant="secondary" leftIcon={<XCircle size={16} />} onClick={() => handleDecide('YANLIS_ESLESME')}>
                                Yanlış Eşleşme (Kapat)
                            </Button>
                            <Button variant="danger" leftIcon={<AlertOctagon size={16} />} onClick={() => handleDecide('DOGRULANDI')}>
                                Doğrula & Dondurma Süreci Başlat
                            </Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-sm text-gray-700">
                        <div className="p-3 bg-red-50 text-red-800 rounded-lg border border-red-200">
                            <strong>Dikkat:</strong> MASAK ve 6415 sayılı Kanun gereği kararsız bırakılan uyarılarda kurum yükümlü tutulur. Karar gerekçesi denetim izine otomatik yazılır.
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                            <div><strong>Müşteri:</strong> {selectedMatch.musteriAd}</div>
                            <div><strong>Hedef Liste:</strong> {selectedMatch.liste}</div>
                            <div><strong>Skor:</strong> %{selectedMatch.skor}</div>
                            <div><strong>Tarih:</strong> {formatDate(selectedMatch.tarih)}</div>
                        </div>

                        <div>
                            <FormTextarea label="Karar Gerekçesi (Zorunlu)" className="text-xs"
                                rows={3}
                                placeholder="Eşleşmenin doğrulama veya yanlış eşleşme gerekçesini giriniz..."
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            ></FormTextarea>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}


export default function SanctionResultsPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionResultsPageContent />
        </RequireRole>
    );
}
