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
import { ShieldAlert, AlertOctagon, Calendar, ShieldCheck, Activity } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import EslesmeListesi from '@/components/sanction/EslesmeListesi';
import { sanctionApi } from '@/lib/sanction-api';
import { formatDate } from '@/lib/format-utils';
import { useAuth } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';

function SanctionResultsPageContent() {
    const { showToast } = useToast();
    const { yetkili } = useAuth();

    const [activeTab, setActiveTab] = useUrlTab(['matches', 'masak'] as const, 'matches');
    // MASAK ŞİB Kuyruğu state
    const [masakScanning, setMasakScanning] = useState(false);
    const [selectedMasakCase, setSelectedMasakCase] = useState<any>(null);
    const [masakDecisionStatus, setMasakDecisionStatus] = useState<'MASAK_Bildirildi' | 'Kapatildi_Suphesiz' | 'İncelemede'>('MASAK_Bildirildi');
    const [masakReason, setMasakReason] = useState('');

    const vakalar = useSunucuListesi(
        async ({ suzgec, ara, ...i }): Promise<{ items: any[]; total: number; ozet?: { toplam: number; geciken: number; yaklasan: number } }> => (activeTab === 'masak' ? sanctionApi.getMasakCases({ ...i, search: ara, status: suzgec.durum.join(','), sure: suzgec.gecikme.join(',') }) : { items: [], total: 0 }),
        {
            ara: ['musteri', 'takipKodu', 'senaryo', 'aciklama'], sira: { sutun: 'created_at', yon: 'desc' }, sayfaBoyu: 10, hata: 'Kayıtlar okunamadı.',
            suzgec: { durum: { secenekler: secenekler({ 'İncelemede': 'İncelemede', MASAK_Bildirildi: 'MASAK’a Bildirildi', Kapatildi_Suphesiz: 'Şüphesiz Kapatıldı' }) }, gecikme: { secenekler: secenekler({ GECIKTI: 'Süresi Geçen', KRITIK: 'Son 2 İş Günü' }) } },
        },
    );
    const { yenile: loadMasakCases } = vakalar;
    const masakCases = vakalar.veri?.items ?? [];
    useEffect(() => { if (activeTab === 'masak') loadMasakCases(); }, [activeTab, loadMasakCases]);

    const handleRunMasakScan = async () => {
        setMasakScanning(true);
        try {
            const res = await sanctionApi.runMasakScan();
            showToast(
                res?.yeni_vaka_sayisi ? `Tarama tamamlandı, ${res.yeni_vaka_sayisi} yeni kayıt incelemenizi bekliyor.` : 'Tarama tamamlandı. Yeni kayıt yok.',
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
            showToast('Kararın gerekçesini yazın.', 'warning');
            return;
        }
        try {
            await sanctionApi.updateMasakCaseStatus(selectedMasakCase.id, masakDecisionStatus, masakReason.trim());
            showToast('Kaydın durumu güncellendi.', 'success');
            setSelectedMasakCase(null);
            setMasakReason('');
            await loadMasakCases();
        } catch (e: any) {
            showToast(e?.message || 'MASAK kararı kaydedilemedi.', 'error');
        }
    };

    const vakaOzeti = vakalar.veri?.ozet;

    return (
        <div className="space-y-6">
            <SegmentedTabs
                activeTab={activeTab}
                onChange={(id) => setActiveTab(id as 'matches' | 'masak')}
                tabs={[
                    { id: 'matches', label: 'Yaptırım Eşleşmeleri', icon: ShieldAlert },
                    { id: 'masak', label: 'Şüpheli İşlem Bildirimleri', icon: Activity, count: vakaOzeti?.toplam || undefined },
                ]}
            />

            {activeTab === 'matches' && <EslesmeListesi />}

            {activeTab === 'masak' && (
                <div className="space-y-4">
                    <Alert
                        variant={vakaOzeti?.geciken ? 'error' : 'info'}
                        title="MASAK'a bildirim süresi 10 iş günü"
                        description="Süre, şüpheli işlemin öğrenildiği gün başlar."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard
                            title="Toplam Kayıt"
                            value={vakaOzeti?.toplam}
                            icon={Activity}
                            active={!vakalar.suzulu} onClick={vakalar.temizle}
                        />
                        <StatCard title="Son 2 İş Günü" value={vakaOzeti?.yaklasan} tone="warning" icon={AlertOctagon} infoTooltip="Bildirim süresinin dolmasına en çok 2 iş günü kalan, incelemedeki kayıtlar" {...vakalar.kart('gecikme', ['KRITIK'])} />
                        <StatCard title="Süresi Geçen" value={vakaOzeti?.geciken} tone="danger" icon={ShieldAlert} {...vakalar.kart('gecikme', ['GECIKTI'])} />
                    </div>

                    <PageToolbar
                        cubuk={vakalar.cubuk}
                        rightActions={
                            <Button variant="primary" isLoading={masakScanning} leftIcon={<Activity size={16} />} onClick={handleRunMasakScan}>
                                Şüpheli İşlem Taraması Yap
                            </Button>
                        }
                    />

                    <DataTable
                        data={masakCases}
                        rowKey="id"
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
                                render: (item: any) => (
                                <TableActions items={[
                                    { islem: 'kararVer', onClick: () => { setSelectedMasakCase(item); setMasakDecisionStatus('MASAK_Bildirildi'); setMasakReason(''); } },
                                ]} />
                            )
                            }
                        ]}
                        {...vakalar.tablo} totalItems={vakalar.veri?.total ?? 0}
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
