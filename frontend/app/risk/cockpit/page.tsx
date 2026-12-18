'use client';
import RequireRole from '@/components/auth/RequireRole';

import React, { useState, useEffect } from 'react';
import { AlertTriangle, TrendingUp, Download, ShieldCheck, Upload, Activity, Database, Info, ArrowRight, FileText, BarChart3 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import LoadingState from '@/components/ui/LoadingState';
import Button from '@/components/ui/Button';
import DataUploadModal from '@/components/risk/DataUploadModal';
import RiskLimitsModal from '@/components/risk/RiskLimitsModal';
import StatCard from '@/components/ui/StatCard';
import MoneyText from '@/components/ui/MoneyText';
import { useToast } from '@/components/Toast';
import DashboardWidget from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';
import Tooltip from '@/components/ui/Tooltip';
import Link from 'next/link';

import PageHeader from '@/components/ui/PageHeader';
import SectionHeader from '@/components/ui/SectionHeader';
import Alert from '@/components/ui/Alert';
import Modal from '@/components/ui/Modal';
import Badge from '@/components/ui/Badge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { riskApi } from '@/lib/risk-api';
import { autoSizeWorksheetColumns } from '@/lib/export-utils';
import { TFS_KPI_GUIDE } from '@/lib/risk-tfs-guide';

// KPI kod → Türkçe açıklama haritası
const KPI_LABELS: Record<string, string> = {
    'NPL': 'Takipteki Alacak Oranı',
    'LCR': 'Likidite Yeterlilik Oranı',
    'IPTAL_ORANI': 'Aylık İptal/Cayma Oranı',
    'TESLIMAT_BASKI': 'Teslimat Baskı Oranı',
    'TESLIMAT_YUKUMLULUGU': 'Teslimat Yükümlülüğü',
    'DPD_DAGILIM': 'Gecikme (DPD) Dağılımı',
    'KONSANTRASYON_BOLGE': 'Bölge Yoğunlaşması',
    'KONSANTRASYON_VADE': 'Vade Yoğunlaşması',
    'KONSANTRASYON_TUZEL': 'Tüzel Kişi Yoğunlaşması',
    'FINANSMAN_LIMITI': 'Toplam Finansman Limiti',
    'OZKAYNAK_YETERLILIK': 'Öz Kaynak Yeterlilik Oranı',
    'KONSANTRASYON_RISK_GRUBU': 'Risk Grubu Yoğunlaşması',
};

// KPI açıklama ve mevzuat dayanağı tooltip'leri
const KPI_TOOLTIPS: Record<string, string> = {
    'NPL': 'Mevzuat Dayanağı: Finansal Kiralama, Faktoring, Finansman ve Tasarruf Finansman Şirketlerinin Muhasebe Uygulamaları ile Finansal Tabloları Hakkında Yönetmelik (Tasfiye Olunacak Alacaklar Esasları). Toplam portföye oran sınırı: %5.',
    'LCR': 'Mevzuat Dayanağı: 28 Kasım 2025 tarih ve 33091 sayılı Resmî Gazete\'de yayımlanan Tasarruf Finansman Şirketlerinin Likidite Yeterlilik Oranının Hesaplanmasına İlişkin Tebliğ (Md. 4). Haftalık basit aritmetik ortalama asgari limit: %100.',
    'IPTAL_ORANI': 'Mevzuat Dayanağı: 6361 Sayılı Kanun (Md. 39/A - Tasarruf Finansman Sözleşmesinden Cayma ve Fesih Hakları). Müşterinin ilk 14 günde cayma ve sonrasında fesih haklarının kullanımı izleme oranı.',
    'TESLIMAT_BASKI': 'Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik (Md. 20 - Fon Havuzu Yönetimi). Gelecek 12 aylık teslimat taahhütlerinin fon havuzuna oranı.',
    'TESLIMAT_YUKUMLULUGU': 'Mevzuat Dayanağı: Tasarruf Finansman Faaliyet Esasları Yönetmeliği. 30 gün içinde teslim edilmesi gereken sözleşmelerin toplam finansman yükümlülüğü (₺).',
    'DPD_DAGILIM': 'Mevzuat Dayanağı: TFRS 9 Finansal Araçlar Standardı. Alacakların gecikme günlerine (Days Past Due - DPD) göre sınıflandırılması ve karşılık hesabı.',
    'KONSANTRASYON_BOLGE': 'Mevzuat Dayanağı: Risk Yönetimi ve İç Kontrol Esasları. Tek bir coğrafi bölgedeki en yüksek portföy yoğunlaşması. Alarm sınırı: %30.',
    'KONSANTRASYON_VADE': 'Mevzuat Dayanağı: Vade Riski Yönetim Rehberi. Tek bir vade grubundaki en yüksek portföy yoğunlaşması.',
    'KONSANTRASYON_TUZEL': 'Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik (Md. 15 - Finansman Sınırları). Tek bir tüzel kişiye verilebilecek finansman sınırları ve konsantrasyon takibi.',
    'FINANSMAN_LIMITI': 'Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik (Md. 22). Toplam finansman tutarı, tasarruf fon havuzu ile öz kaynakları toplamının %200\'ünü aşamaz.',
    'OZKAYNAK_YETERLILIK': 'Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik. Öz Kaynağın, toplam sözleşme tutarına oranı asgari %3 olmalıdır.',
    'KONSANTRASYON_RISK_GRUBU': 'Mevzuat Dayanağı: Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik (Aralık 2023 değişikliği). İlişkili kişi ve ortaklıklardan oluşan risk grubunun toplam yoğunlaşma takibi.',
};

const { API_BASE_URL: API_BASE } = require('@/lib/config');

function RiskCockpitPageContent() {
    const { showToast } = useToast();
    const [riskData, setRiskData] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isLimitsModalOpen, setIsLimitsModalOpen] = useState(false);
    const [hasBalanceSheet, setHasBalanceSheet] = useState<boolean>(true);
    const [selectedKpiGuide, setSelectedKpiGuide] = useState<{ kpi: any; guide: any } | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [response, bsRes] = await Promise.all([
                apiClient.getRiskSummary('BAZ'),
                riskApi.getBalanceSheet().catch(() => null),
            ]);
            const rawData = response.ozet || [];
            if (bsRes?.dataCompleteness) {
                setHasBalanceSheet(Boolean(bsRes.dataCompleteness.hasBalanceSheet));
            }

            // DEDUPLICATION: Sadece en güncel KPI'ları al
            const latestKpis = Object.values(rawData.reduce((acc: any, curr: any) => {
                acc[curr.kpi_kodu] = curr;
                return acc;
            }, {}));

            setRiskData(latestKpis);
        } catch (error) {
            console.error('Risk verisi çekilemedi:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleExportBddk = async (type: 'lyo' | 'npl') => {
        try {
            const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
            const response = await fetch(`${API_BASE}/risk/bddk-export/${type}`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (!response.ok) throw new Error('Rapor alınamadı');
            const data = await response.json();

            const XLSX = await import('xlsx');
            const wb = XLSX.utils.book_new();
            const label = type === 'lyo' ? 'Likidite Yeterlilik Oranı' : 'Takipteki Alacak Oranı';

            const translateStatus = (status: string) => {
                if (!status) return 'SAĞLIKLI';
                const s = status.toUpperCase();
                if (s === 'RED' || s === 'IHLAL' || s === 'İHLAL') return 'LİMİT İHLALİ';
                if (s === 'YELLOW' || s === 'UYARI') return 'YAKIN İZLEME';
                return 'SAĞLIKLI';
            };

            if (type === 'lyo') {
                // Sheet 1: Rapor Özeti
                const summaryData = [
                    {
                        'Kurum Kodu': data.kurum_kodu,
                        'Rapor Kodu': data.rapor_kodu,
                        'Rapor Dönemi': data.rapor_donemi,
                        'Gösterge': 'Haftalık Ortalama LYO',
                        'Değer': `%${Number(data.haftalik_ortalama_lyo).toFixed(2)}`,
                        'Yasal Sınır': `%${Number(data.yasal_sinir).toFixed(2)}`,
                        'Durum': translateStatus(data.uyum_durumu)
                    }
                ];
                const wsSummary = XLSX.utils.json_to_sheet(summaryData);
                autoSizeWorksheetColumns(wsSummary, summaryData);
                XLSX.utils.book_append_sheet(wb, wsSummary, 'Rapor Özeti');

                // Sheet 2: Günlük Detaylar
                const detailData = (data.gunluk_detaylar || []).map((row: any) => ({
                    'Tarih': row.rapor_tarihi,
                    'Gösterge': 'Likidite Yeterlilik Oranı (LYO)',
                    ...(row.toplam_giris !== undefined ? {
                        'Kasa ve Serbest Katılım (TL)': Number(row.nakit || 0),
                        'Likit Varlık ve Taksit/Org. Ücreti Tahsilatı (TL)': Number(row.likit_varlik || 0),
                        'Toplam Nakit Girişi (TL)': Number(row.toplam_giris || 0),
                        '30 Günlük Tahsisat / Teslimat (TL)': Number(row.teslimat_yukumlulugu_30gun || 0),
                        'Kısa Vadeli Borç / Ayrılma İadesi (TL)': Number(row.kisa_vadeli_yukumluluk || 0),
                        'Toplam Nakit Çıkışı (TL)': Number(row.toplam_cikis || 0),
                    } : {}),
                    'Değer': `%${Number(row.deger).toFixed(2)}`,
                    'Durum': translateStatus(row.durum)
                }));
                const wsDetails = XLSX.utils.json_to_sheet(detailData);
                autoSizeWorksheetColumns(wsDetails, detailData);
                XLSX.utils.book_append_sheet(wb, wsDetails, 'Günlük Detaylar');
            } else {
                // Sheet 1: NPL Rapor Özeti
                const nplData = [
                    {
                        'Kurum Kodu': data.kurum_kodu,
                        'Rapor Kodu': data.rapor_kodu,
                        'Dönem': data.donem,
                        'NPL Oranı': `%${Number(data.npl_orani).toFixed(2)}`,
                        'Yasal Sınır': `%${Number(data.yasal_sinir).toFixed(2)}`,
                        'Durum': translateStatus(data.durum)
                    }
                ];
                const wsNpl = XLSX.utils.json_to_sheet(nplData);
                autoSizeWorksheetColumns(wsNpl, nplData);
                XLSX.utils.book_append_sheet(wb, wsNpl, 'NPL Rapor Özeti');
            }

            // Sheet 3: Kaynak Veri (Sözleşmeler)
            const sourceData = (data.kaynak_veriler || []).map((row: any) => ({
                'Sözleşme No': row.sozlesme_no,
                'Müşteri Ad Soyad': row.ad_soyad,
                'Segment': row.segment,
                'Bölge': row.bolge,
                'Şube': row.sube,
                'Toplam Tutar': `₺${Number(row.tutar).toLocaleString('tr-TR')}`,
                'Vade (Ay)': row.vade,
                'Gecikme Günü (DPD)': row.gecikme_gunu,
                'Durum': row.durum === 'TAKIPTE' ? 'TAKİP / NPL' : row.durum === 'AKTIF' ? 'AKTİF' : 'TAMAMLANDI'
            }));
            const wsSource = XLSX.utils.json_to_sheet(sourceData);
            autoSizeWorksheetColumns(wsSource, sourceData);
            XLSX.utils.book_append_sheet(wb, wsSource, 'Kaynak Veri (Sözleşmeler)');

            const typeTitle = type === 'lyo' ? 'Haftalık LYO' : 'Takipteki Alacak (NPL)';
            XLSX.writeFile(wb, `BDDK BVTS ${typeTitle} Raporu - ${new Date().toISOString().split('T')[0]}.xlsx`);
            showToast(`${label} Excel raporu indirildi`, 'success');
        } catch (error) {
            console.error('Rapor üretilirken hata:', error);
            showToast(getUserErrorMessage(error, 'Rapor üretilirken hata oluştu. Backend bağlantısını kontrol edin.'), 'error');
        }
    };

    if (loading) return (
        <div className="space-y-6">
            <PageHeader
                title="Risk Paneli"
                subtitle="Finansman, Likidite, NPL ve Konsantrasyon Göstergeleri"
            />
            <div className="flex items-center justify-center h-[calc(100vh-180px)] w-full">
                <LoadingState message="Risk göstergeleri hesaplanıyor..." className="bg-transparent" />
            </div>
        </div>
    );

    const kritikSayisi = riskData.filter((k: any) => k.risk_seviyesi === 'RED').length;
    const uyariSayisi = riskData.filter((k: any) => k.risk_seviyesi === 'YELLOW').length;
    const isSafe = kritikSayisi === 0;

    // Veri yok durumu
    if (riskData.length === 0) {
        return (
            <div className="space-y-8">
                <PageHeader
                    title="Risk Paneli"
                    subtitle="Finansman, Likidite, NPL ve Konsantrasyon Göstergeleri"
                />
                {/* Rehber Kutusu */}
                <DashboardWidget widgetType="actions" variant="transparent">
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-8">
                        <div className="flex flex-col md:flex-row items-start gap-6">
                            <div className="p-4 bg-slate-100 rounded-xl text-blue-600 shrink-0">
                                <Info className="w-8 h-8" />
                            </div>
                            <div className="flex-1">
                                <h2 className="text-xl font-bold text-blue-900 mb-2">Risk Modülü Kullanım Rehberi</h2>
                                <p className="text-blue-700 text-sm leading-relaxed mb-4">
                                    Risk paneli, yüklediğiniz sözleşme verilerinden otomatik olarak 9 farklı risk göstergesi hesaplar.
                                    İlk adım olarak aşağıdaki butona tıklayarak sözleşme verilerinizi yükleyin.
                                </p>

                                <div className="bg-white/60 rounded-xl p-4 mb-4 border border-blue-100">
                                    <h4 className="text-xs font-semibold text-blue-700 mb-3">Hangi Verilere İhtiyaç Var?</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-blue-800">
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> Müşteri bilgileri (ad, segment, bölge, şube)</div>
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> Sözleşme bilgileri (tutar, vade, başlangıç tarihi)</div>
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> Ödeme hareketleri (tarih, tutar, gecikme günü)</div>
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> Teslimat bilgileri (planlanan/gerçekleşen tarih)</div>
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> Likidite pozisyonu (nakit, likit varlık, yükümlülük)</div>
                                        <div className="flex items-center gap-2"><ArrowRight size={12} className="shrink-0" /> İptal/cayma kayıtları (tarih, neden)</div>
                                    </div>
                                </div>

                                <div className="bg-white/60 rounded-xl p-4 mb-4 border border-blue-100">
                                    <h4 className="text-xs font-semibold text-blue-700 mb-3">Otomatik Hesaplanan Risk Göstergeleri</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm text-blue-800">
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> Takipteki Alacak (NPL)</div>
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> Likidite Yeterlilik (LYO)</div>
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> İptal/Cayma Oranı</div>
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> Teslimat Baskısı</div>
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> Gecikme Dağılımı (DPD)</div>
                                        <div className="flex items-center gap-2"><BarChart3 size={12} className="shrink-0 text-blue-400" /> Bölge/Vade/Tüzel Yoğunlaşma</div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2 mt-2">
                                    <Button variant="primary" onClick={() => setIsUploadModalOpen(true)} leftIcon={<Upload size={16} />}>
                                        Veri Yükleyerek Başla
                                    </Button>
                                    <Link href="/risk/liquidity">
                                        <Button variant="secondary" leftIcon={<BarChart3 size={16} />}>
                                            Haftalık LYO & Veri Rehberi
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </DashboardWidget>

                <DataUploadModal
                    isOpen={isUploadModalOpen}
                    onClose={() => setIsUploadModalOpen(false)}
                    onSuccess={loadData}
                />

                <RiskLimitsModal
                    isOpen={isLimitsModalOpen}
                    onClose={() => setIsLimitsModalOpen(false)}
                    onSuccess={loadData}
                />
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <PageHeader
                title="Risk Paneli"
                subtitle="Finansman, Likidite, NPL ve Konsantrasyon Göstergeleri"
            />
            {/* 1. DURUM ÇUBUĞU */}
            {!hasBalanceSheet && (
                <Alert
                    variant="warning"
                    title="Gerçek TFŞ Bilanço Verisi Henüz Girilmedi"
                    description="Öz Kaynak Yeterliliği (%3), Finansman Limiti (%200) ve Dış Mali Yükümlülük (%30) oranları geçici likidite yedeği üzerinden hesaplanmaktadır. Kurumsal doğruluk için gerçek bilanço öz kaynağını giriniz."
                    action={
                        <Link href="/risk/liquidity">
                            <Button variant="secondary" size="sm">Bilanço & Öz Kaynak Gir</Button>
                        </Link>
                    }
                />
            )}

            <div className={`p-6 rounded-2xl border ${isSafe ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
                <div className="flex items-center gap-4">
                    <div className={`p-3 rounded-xl ${isSafe ? 'bg-slate-100 text-slate-700' : 'bg-slate-100 text-slate-700'}`}>
                        {isSafe ? <ShieldCheck className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                    </div>
                    <div>
                        <h2 className={`text-lg font-bold ${isSafe ? 'text-emerald-900' : 'text-red-900'}`}>
                            {isSafe ? 'Tüm Göstergeler Sağlıklı' : `${kritikSayisi} Kritik Uyarı Mevcut`}
                        </h2>
                        <p className={`text-sm mt-0.5 ${isSafe ? 'text-emerald-700' : 'text-red-700'}`}>
                            {isSafe
                                ? 'Baz senaryoda hiçbir yasal veya iç tüzük sınırı aşılmadı.'
                                : `${kritikSayisi} göstergede limit ihlali tespit edildi${uyariSayisi > 0 ? `, ${uyariSayisi} gösterge yakın izlemede` : ''}.`}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/risk/liquidity">
                        <Button variant="secondary" leftIcon={<BarChart3 size={16} />} className="bg-white">LYO Girişi & Rehber</Button>
                    </Link>
                    <Tooltip content="Likidite Yeterlilik Oranı haftalık raporunu Excel olarak indirir" position="bottom">
                        <Button variant="secondary" onClick={() => handleExportBddk('lyo')} leftIcon={<Download size={16} />} className="bg-white">Likidite Raporu</Button>
                    </Tooltip>
                    <Tooltip content="Takipteki Alacak aylık raporunu Excel olarak indirir" position="bottom">
                        <Button variant="secondary" onClick={() => handleExportBddk('npl')} leftIcon={<Download size={16} />} className="bg-white">Takip Raporu</Button>
                    </Tooltip>
                    <Button variant="secondary" onClick={() => setIsLimitsModalOpen(true)} leftIcon={<ShieldCheck size={16} />} className="bg-white">
                        Risk Limitleri (İştahı)
                    </Button>
                    <Button variant="primary" onClick={() => setIsUploadModalOpen(true)} leftIcon={<Upload size={16} />}>
                        Veri Yükle
                    </Button>
                </div>
            </div>

            {/* 2. ÖZET KPI KARTLARI */}
            <div>
                <SectionHeader
                    variant="plain"
                    title="Risk Göstergeleri"
                    icon={Activity}
                    rightContent={
                        <Link href="/risk/scenarios" className="text-sm text-primary font-semibold hover:underline flex items-center gap-1">
                            Senaryo Analizi <ArrowRight size={14} />
                        </Link>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {riskData.map((kpi: any, idx: number) => {
                        let color: any = 'green';
                        let badgeText = 'Sağlıklı';

                        if (kpi.risk_seviyesi === 'RED') {
                            color = 'red';
                            badgeText = 'Limit İhlali';
                        } else if (kpi.risk_seviyesi === 'YELLOW') {
                            color = 'orange';
                            badgeText = 'Yakın İzleme';
                        }

                        const guide = TFS_KPI_GUIDE[kpi.kpi_kodu];
                        const kpiLabel = guide?.label || KPI_LABELS[kpi.kpi_kodu] || kpi.kpi_kodu;
                        const kpiTooltip = guide?.regulation || KPI_TOOLTIPS[kpi.kpi_kodu];

                        const formatKpiValue = (code: string, value: number) => {
                            if (code === 'TESLIMAT_YUKUMLULUGU') {
                                return `₺${value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            }
                            if (code === 'VADE_SINIRI_MEVZUAT_UYUM') {
                                return `${Math.round(value)} Sözleşme`;
                            }
                            
                            const percentageKpis = [
                                'NPL', 'LCR', 'IPTAL_ORANI', 'DPD_DAGILIM', 
                                'KONSANTRASYON_BOLGE', 'KONSANTRASYON_VADE', 'KONSANTRASYON_TUZEL',
                                'KONSANTRASYON_TEKIL_MUSTERI', 'FINANSMAN_LIMITI', 'OZKAYNAK_YETERLILIK',
                                'KONSANTRASYON_RISK_GRUBU', 'MALI_YUKUMLULUK_OZKAYNAK', 'CEKILISLI_GRUP_DOLULUK_ORANI',
                                'TESLIMAT_BASKI'
                            ];
                            
                            if (percentageKpis.includes(code)) {
                                return `%${value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            }
                            return value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                        };

                        const isMoneyKpi = kpi.kpi_kodu === 'TESLIMAT_YUKUMLULUGU';

                        return (
                            <StatCard
                                key={idx}
                                title={kpiLabel}
                                value={isMoneyKpi ? <MoneyText value={kpi.deger} /> as any : formatKpiValue(kpi.kpi_kodu, Number(kpi.deger))}
                                color={color}
                                infoTooltip={kpiTooltip}
                                badgeText={badgeText}
                                subtext="Detay & TFŞ Mevzuat Rehberi için tıklayın"
                                onClick={() => setSelectedKpiGuide({ kpi, guide })}
                            />
                        );
                    })}
                </div>
            </div>

            {/* 3. HIZLI ERİŞİM LINKLERI */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Link href="/risk/liquidity" className="group p-5 bg-white border border-gray-200 rounded-2xl hover:border-primary/30 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 group-hover:bg-slate-100 transition-colors">
                            <BarChart3 size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-900 group-hover:text-primary transition-colors">Haftalık LYO & Rehber</h4>
                            <p className="text-xs text-gray-500">Günlük likidite girişi ve TFŞ şablonları</p>
                        </div>
                    </div>
                </Link>

                <Link href="/risk/alerts" className="group p-5 bg-white border border-gray-200 rounded-2xl hover:border-primary/30 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center text-red-500 group-hover:bg-slate-100 transition-colors">
                            <AlertTriangle size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-900 group-hover:text-primary transition-colors">Risk Uyarıları</h4>
                            <p className="text-xs text-gray-500">Eşik aşımları ve limit ihlalleri</p>
                        </div>
                    </div>
                </Link>

                <Link href="/risk/contracts" className="group p-5 bg-white border border-gray-200 rounded-2xl hover:border-primary/30 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-500 group-hover:bg-slate-100 transition-colors">
                            <FileText size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-900 group-hover:text-primary transition-colors">Sözleşme Analizi</h4>
                            <p className="text-xs text-gray-500">Portföy bazlı detaylı inceleme</p>
                        </div>
                    </div>
                </Link>

                <Link href="/risk/scenarios" className="group p-5 bg-white border border-gray-200 rounded-2xl hover:border-primary/30 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-500 group-hover:bg-purple-100 transition-colors">
                            <Activity size={20} />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-900 group-hover:text-primary transition-colors">Senaryo Analizi</h4>
                            <p className="text-xs text-gray-500">Stres testleri ve simülasyonlar</p>
                        </div>
                    </div>
                </Link>
            </div>

            <DataUploadModal
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                onSuccess={loadData}
            />

            <RiskLimitsModal
                isOpen={isLimitsModalOpen}
                onClose={() => setIsLimitsModalOpen(false)}
                onSuccess={loadData}
            />

            {selectedKpiGuide && (
                <Modal
                    isOpen={!!selectedKpiGuide}
                    onClose={() => setSelectedKpiGuide(null)}
                    title={selectedKpiGuide.guide?.label || KPI_LABELS[selectedKpiGuide.kpi.kpi_kodu] || selectedKpiGuide.kpi.kpi_kodu}
                    size="lg"
                    footer={
                        <div className="flex justify-end w-full">
                            <Button variant="primary" onClick={() => setSelectedKpiGuide(null)}>Kapat</Button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs text-slate-700">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="info" size="sm">{selectedKpiGuide.guide?.category || 'TFŞ Risk Göstergesi'}</Badge>
                            <Badge
                                variant={selectedKpiGuide.kpi.risk_seviyesi === 'RED' ? 'danger' : selectedKpiGuide.kpi.risk_seviyesi === 'YELLOW' ? 'warning' : 'success'}
                                size="sm"
                            >
                                {selectedKpiGuide.kpi.risk_seviyesi === 'RED' ? 'Limit İhlali' : selectedKpiGuide.kpi.risk_seviyesi === 'YELLOW' ? 'Yakın İzleme' : 'Sağlıklı'}
                            </Badge>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                            <div className="font-bold text-slate-900">Mevzuat Dayanağı & Formül</div>
                            <div>{selectedKpiGuide.guide?.regulation || '-'}</div>
                            <div className="text-slate-500 pt-1"><strong>Formül:</strong> {selectedKpiGuide.guide?.formula || '-'}</div>
                        </div>
                        <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1">
                            <div className="font-bold text-amber-900">Konjonktürel TFŞ Etkisi (Neden Değişir?)</div>
                            <div className="text-amber-900/90">{selectedKpiGuide.guide?.conjuncturalImpact || '-'}</div>
                        </div>
                        <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 space-y-1">
                            <div className="font-bold text-blue-900">Hesaplama İçin Gerekli Kaynak Veriler</div>
                            <div className="text-blue-900/90">{selectedKpiGuide.guide?.requiredData || '-'}</div>
                        </div>
                        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
                            <div className="font-bold text-emerald-900">İhlal / Erken Uyarı Halinde Önerilen Aksiyon</div>
                            <div className="text-emerald-900/90">{selectedKpiGuide.guide?.remediationAction || '-'}</div>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}


export default function RiskCockpitPage() {
    return (
        <RequireRole allowedRoles={['RISK_UZMANI', 'RISK_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <RiskCockpitPageContent />
        </RequireRole>
    );
}
