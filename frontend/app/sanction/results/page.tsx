'use client';
import FormTextarea from '@/components/ui/FormTextarea';


import { useState, useEffect } from 'react';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import StatCard from '@/components/ui/StatCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import CustomSelect from '@/components/ui/CustomSelect';
import MoneyText from '@/components/ui/MoneyText';
import Alert from '@/components/ui/Alert';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { ShieldAlert, AlertOctagon, Calendar, ShieldCheck, Activity } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import EslesmeListesi from '@/components/sanction/EslesmeListesi';
import { sanctionApi } from '@/lib/sanction-api';
import { formatDate } from '@/lib/audit-utils';
import Pagination from '@/components/ui/Pagination';
import { useAuth } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';
import TableActions from '@/components/ui/TableActions';

function SanctionResultsPageContent() {
    const { showToast } = useToast();
    const { yetkili } = useAuth();

    const [activeTab, setActiveTab] = useUrlTab(['matches', 'masak'] as const, 'matches');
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

    useEffect(() => {
        if (activeTab === 'masak') loadMasakCases();
    }, [activeTab, masakPage, masakSearch, masakStatusFilter]);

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

    const overdueMasakCount = masakCases.filter((c) => c.slaStatus === 'GECIKTI').length;
    const criticalMasakCount = masakCases.filter((c) => c.slaStatus === 'KRITIK').length;

    return (
        <div className="space-y-6">
            <SegmentedTabs
                activeTab={activeTab}
                onChange={(id) => setActiveTab(id as 'matches' | 'masak')}
                tabs={[
                    { id: 'matches', label: 'Yaptırım Eşleşmeleri', icon: ShieldAlert },
                    { id: 'masak', label: 'Şüpheli İşlem Bildirimleri', icon: Activity, count: masakTotal || undefined },
                ]}
            />

            {activeTab === 'matches' && <EslesmeListesi />}

            {activeTab === 'masak' && (
                <div className="space-y-4">
                    <Alert
                        variant={overdueMasakCount > 0 ? 'error' : 'info'}
                        title="MASAK'a bildirim süresi 10 iş günü"
                        description="Süre, şüpheli işlemin öğrenildiği gün başlar."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard
                            title="Toplam MASAK ŞİB Vakası"
                            value={masakTotal}
                            icon={Activity}
                            active={masakStatusFilter.length === 0}
                            onClick={() => { setMasakStatusFilter([]); setMasakPage(1); }}
                        />
                        <StatCard title="SLA Kritik (<= 2 İş Günü)" value={criticalMasakCount} tone="danger" icon={AlertOctagon} />
                        <StatCard title="SLA Gecikmiş" value={overdueMasakCount} tone="danger" icon={ShieldAlert} />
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
                                        <div className="text-2xs text-slate-500 tabular-nums">Son: {item.slaDeadline || '-'}</div>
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
                                header: 'İşlemler',
                                width: '130px',
                                align: 'center',
                                render: (item: any) => (
                                <TableActions items={[
                                    { islem: 'kararVer', onClick: () => { setSelectedMasakCase(item); setMasakDecisionStatus('MASAK_Bildirildi'); setMasakReason(''); } },
                                ]} />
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

            {selectedMasakCase && (
                <Modal
                    isOpen={!!selectedMasakCase}
                    onClose={() => setSelectedMasakCase(null)}
                    title="Şüpheli İşlem Değerlendirmesi"
                altBaslik={selectedMasakCase.trackingCode}
                    size="md"
                    footer={<ModalFooter onCancel={() => setSelectedMasakCase(null)} onSubmit={handleMasakDecision} submitText="Kararı Kaydet" />}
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
                            placeholder="MASAK ŞİB referans numarası veya şüphesiz kapatma gerekçesini girin..."
                            value={masakReason}
                            onChange={(e) => setMasakReason(e.target.value)}
                        />
                    </div>
                </Modal>
            )}

        </div>
    );
}


export default function SanctionResultsPage() {
    return (
        <SanctionResultsPageContent />
    );
}
