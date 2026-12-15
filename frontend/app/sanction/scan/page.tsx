'use client';
import PageHeader from '@/components/ui/PageHeader';
import FormInput from '@/components/ui/FormInput';
import RequireRole from '@/components/auth/RequireRole';


import { useState } from 'react';
import PageToolbar from '@/components/ui/PageToolbar';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import { Search, ShieldAlert, CheckCircle, RefreshCw, UserCheck, AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/Toast';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import StatusBadge from '@/components/ui/StatusBadge';
import Link from 'next/link';
import { sanctionApi } from '@/lib/sanction-api';

function SanctionScanPageContent() {
    const { showToast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [scanType, setScanType] = useState('ANLIK');
    const [scoreFilter, setScoreFilter] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState<any[]>([]);
    const [hasScanned, setHasScanned] = useState(false);

    const handleRunScan = async () => {
        if (scanType !== 'PORTFOLIO' && !searchTerm.trim()) {
            showToast('Anlık veya PEP taraması için müşteri adı veya TCKN/VKN giriniz.', 'warning');
            return;
        }
        setLoading(true);
        showToast('MASAK, OFAC, BM ve AB listeleri üzerinde canlı yaptırım taraması yürütülüyor...', 'info');
        try {
            let resData: any;
            if (scanType === 'PORTFOLIO') {
                resData = await sanctionApi.screenPortfolio();
                showToast(`Portföy taraması tamamlandı! ${resData.eslesmeSayisi || 0} yeni eşleşme kaydedildi.`, 'success');
                const latest = await sanctionApi.getMatches({ page: 1, pageSize: 50 });
                resData = latest;
            } else {
                resData = await sanctionApi.runScan({ query: searchTerm.trim(), mode: scanType });
                const hitCount = (resData?.matches || []).length;
                if (hitCount > 0) {
                    showToast(`Tarama tamamlandı! ${hitCount} potansiyel eşleşme bulundu.`, 'warning');
                } else {
                    showToast('Tarama tamamlandı. Herhangi bir yaptırım eşleşmesine rastlanmadı.', 'success');
                }
            }

            const rawList = Array.isArray(resData) ? resData : (resData?.matches || resData?.items || []);
            const formatted = rawList.map((m: any) => ({
                id: m.id,
                musteriId: m.musteriId || m.musteri?.musteri_id || '-',
                adSoyad: m.musteriAd || m.musteri?.ad_soyad || '-',
                tckn: m.tckn || (m.musteri?.tckn ? `***${String(m.musteri.tckn).slice(-4)}` : '-'),
                skor: m.skor ?? 0,
                eslesmeTuru: m.eslesmeTuru || 'BULANIK',
                liste: m.liste || m.entity?.list?.ad || 'Yaptırım Listesi',
                durum: m.durum || 'ACIK'
            }));

            setResults(formatted);
            setHasScanned(true);
        } catch (e: any) {
            showToast(e?.message || 'Canlı yaptırım taraması yürütülürken hata oluştu', 'error');
        } finally {
            setLoading(false);
        }
    };

    const filteredResults = results.filter(r => {
        const riskLevel = r.skor >= 95 ? 'KRİTİK' : 'ORTA';
        if (scoreFilter.length > 0 && !scoreFilter.includes(riskLevel)) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <PageHeader title="Müşteri & İşlem Taraması" subtitle="Gerçek ve tüzel kişi verilerinin uluslararası yaptırım listelerinde anlık sorgulanması" />
            <div className="card p-6 bg-white border border-gray-100 shadow-sm space-y-6 rounded-2xl">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Müşteri Ad Soyad veya TCKN / Vergi No</label>
                        <FormInput
                            type="text"
                            leftIcon={<Search size={18} />}
                            placeholder="Örn: Ahmet Yılmaz veya 10928374652"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Tarama Modu</label>
                        <CustomSelect
                            options={[
                                { value: 'ANLIK', label: 'Anlık Canlı Müşteri Taraması' },
                                { value: 'PORTFOLIO', label: 'Tüm Portföyü Yeniden Tara (Cron)' },
                                { value: 'PEP', label: 'Siyasi Nüfuzlu Kişi (PEP) Kontrolü' },
                            ]}
                            value={scanType}
                            onChange={(val) => setScanType(val as string)}
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                    <Button variant="secondary" onClick={() => { setSearchTerm(''); setResults([]); setHasScanned(false); }}>Temizle</Button>
                    <Button variant="primary" isLoading={loading} leftIcon={<Search size={18} />} onClick={handleRunScan}>
                        Yaptırım Taramasını Başlat
                    </Button>
                </div>
            </div>

            {hasScanned && (
                <div className="space-y-4">
                    <PageToolbar
                        searchPlaceholder="Sonuçlarda filtrele..."
                        filters={
                            <DataFilterPanel
                                data={results}
                                onClear={() => setScoreFilter([])}
                                fields={[
                                    {
                                        id: 'skor',
                                        label: 'Eşleşme Riski',
                                        accessor: (r) => (r.skor >= 95 ? 'KRİTİK' : 'ORTA'),
                                        value: scoreFilter,
                                        onChange: setScoreFilter,
                                        baseOptions: [
                                            { value: 'KRİTİK', label: 'Kritik (%95+)' },
                                            { value: 'ORTA', label: 'Orta (%85–%94)' },
                                        ],
                                        labelMap: {
                                            'KRİTİK': 'Kritik (%95+)',
                                            'ORTA': 'Orta (%85–%94)',
                                        },
                                    },
                                ]}
                            />
                        }
                    />

                    <DataTable
                        columns={[
                            { key: 'musteriId', header: 'Müşteri No', width: '120px' },
                            { key: 'adSoyad', header: 'Müşteri Ad Soyad', sortable: true },
                            { key: 'tckn', header: 'TCKN / Kimlik', width: '130px' },
                            { key: 'liste', header: 'Hedef Yaptırım Listesi' },
                            {
                                key: 'skor',
                                header: 'Eşleşme Skoru',
                                width: '130px',
                                render: (item: any) => (
                                    <StatusBadge value={item.skor >= 95 ? 'KRİTİK' : 'ORTA'} type="risk" />
                                )
                            },
                            {
                                key: 'action',
                                header: 'İşlem',
                                width: '160px',
                                align: 'center',
                                render: (item: any) => (
                                    <Link href="/sanction/results">
                                        <Button size="sm" variant="danger" className="!text-xs">Eşleşmeleri İncele</Button>
                                    </Link>
                                )
                            }
                        ]}
                        data={filteredResults}
                        searchTerm={searchTerm}
                        onClearFilters={() => setScoreFilter([])}
                        rowKey="id"
                    />
                </div>
            )}
        </div>
    );
}


export default function SanctionScanPage() {
    return (
        <RequireRole allowedRoles={['UYUM_GOREVLISI', 'UYUM_YONETICISI', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <SanctionScanPageContent />
        </RequireRole>
    );
}
