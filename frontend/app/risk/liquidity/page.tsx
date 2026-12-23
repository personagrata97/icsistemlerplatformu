'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
    Scale, Plus, Download, Upload, Trash2, Edit2, BookOpen, Landmark, CalendarClock,
    AlertTriangle, ShieldCheck, ArrowUpRight, ArrowDownRight, FileSpreadsheet
} from 'lucide-react';
import RequireRole from '@/components/auth/RequireRole';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import SectionCard from '@/components/ui/SectionCard';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable, { Column } from '@/components/ui/DataTable';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormInput from '@/components/ui/FormInput';
import DatePicker from '@/components/ui/DatePicker';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/ui/StatusBadge';
import MoneyText from '@/components/ui/MoneyText';
import DateDisplay from '@/components/ui/DateDisplay';
import TableActions from '@/components/ui/TableActions';
import LoadingState from '@/components/ui/LoadingState';
import ConfirmModal from '@/components/ConfirmModal';
import DataUploadModal from '@/components/risk/DataUploadModal';
import { useToast } from '@/components/Toast';
import { riskApi } from '@/lib/risk-api';
import { downloadBalanceSheetTemplate, downloadContractPortfolioTemplate, downloadWeeklyLyoTemplate } from '@/lib/risk-templates';
import { autoSizeWorksheetColumns } from '@/lib/export-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import useUrlTab from '@/hooks/useUrlTab';

interface LiquidityPositionRow {
    id: string;
    tarih: string;
    nakit: number;
    likit_varlik: number;
    kisa_vadeli_yukumluluk: number;
    teslimat_yukumlulugu_30gun: number;
    toplam_giris: number;
    toplam_cikis: number;
    gunluk_lyo: number;
    risk_seviyesi: 'GREEN' | 'YELLOW' | 'RED';
    bddk_mesaji: string;
}

interface WeeklySummary {
    haftalik_ortalama_lyo: number;
    gun_sayisi: number;
    uyum_durumu: string;
    risk_seviyesi: string;
    bddk_uyari_mesaji: string;
    son_tarih: string | null;
    ardisik_200_alti_hafta?: number;
    alti_hafta_bildirim_zorunlu?: boolean;
    yillik_100_alti_ihlal_sayisi?: number;
    yillik_kalan_ihlal_hakki?: number;
    haftalik_seri?: Array<{
        hafta: string;
        baslangic: string;
        bitis: string;
        ortalama_lyo: number;
        gun_sayisi: number;
        durum: string;
    }>;
}

interface TfsReportingGuideRow {
    id: string;
    raporAdi: string;
    riskTuru: string;
    siklik: string;
    mevzuatVeLimit: string;
    gerekliVeriler: string;
    neredenGirilir: string;
    hedefYol: string;
}

const TFS_REPORTING_GUIDE: TfsReportingGuideRow[] = [
    {
        id: 'LYO',
        raporAdi: 'Haftalık Likidite Yeterlilik Oranı (LYO)',
        riskTuru: 'Likidite Riski',
        siklik: 'Haftalık (Günlük takip, son 7 günün basit aritmetik ortalaması)',
        mevzuatVeLimit: '28.11.2025 RG 33091 Tebliğ Md. 4 | Asgari %100, İvedi BDDK Bildirim %120 altı, 6 hafta %200 altı uyarı',
        gerekliVeriler: 'Tarih, Kasa ve serbest katılım hesapları, Likit varlık + 30 günlük taksit/organizasyon ücreti tahsilatları, 30 günlük planlanan tahsisat (teslimat) ödemeleri, ayrılma/iptal iadeleri ve kısa vadeli yükümlülükler',
        neredenGirilir: 'Likidite (LYO) Pozisyon Girişi veya LYO Excel Şablonu',
        hedefYol: '/risk/liquidity',
    },
    {
        id: 'NPL',
        raporAdi: 'Aylık Tasfiye Olunacak Alacaklar (NPL)',
        riskTuru: 'Alacak & Tahsilat Riski',
        siklik: 'Aylık',
        mevzuatVeLimit: 'TFRS 9 Grup 3-4-5 & TFŞ Muhasebe Yönetmeliği | Sektörel takip eşiği: %3 uyarı, %5 kritik ihlal',
        gerekliVeriler: 'Sözleşme no, tasarruf/finansman büyüklüğü, vade, tahsisat sonrası 90+ gün gecikme (DPD) gün sayısı ve kalan bakiye',
        neredenGirilir: 'Risk Paneli - Veri Yükle (Sözleşme Şablonu)',
        hedefYol: '/risk/cockpit',
    },
    {
        id: 'OZKAYNAK',
        raporAdi: 'Öz Kaynak Yeterlilik Oranı',
        riskTuru: 'Sermaye & Bilanço Riski',
        siklik: 'Çeyreklik / Sürekli İzleme',
        mevzuatVeLimit: 'TFŞ Kuruluş ve Faaliyet Esasları Yönetmeliği | Öz kaynak / Toplam sözleşme tutarı asgari %3 (%5 altı erken uyarı)',
        gerekliVeriler: 'Güncel nakit/likit varlık ve öz kaynak tutarı + iptal edilmemiş toplam aktif sözleşme portföy tutarı',
        neredenGirilir: 'Likidite Pozisyonu + Sözleşme Portföyü',
        hedefYol: '/risk/liquidity',
    },
    {
        id: 'FINANSMAN_LIMITI',
        raporAdi: 'Toplam Finansman Limiti Oranı',
        riskTuru: 'Büyüme & Havuz Dengesi Riski',
        siklik: 'Sürekli / Aylık',
        mevzuatVeLimit: 'TFŞ Yönetmeliği Md. 22 | Sağlanan finansman, tasarruf fon havuzu + öz kaynak toplamının %200\'ünü aşamaz (%170 uyarı)',
        gerekliVeriler: 'Teslimatı (tahsisatı) gerçekleşmiş sözleşmeler toplamı, aktif tasarruf havuzu tutarı ve öz kaynak tutarı',
        neredenGirilir: 'Sözleşme Portföyü + Likidite Pozisyonu',
        hedefYol: '/risk/contracts',
    },
    {
        id: 'MALI_YUKUMLULUK',
        raporAdi: 'Dış Mali Yükümlülük Sınırı',
        riskTuru: 'Borçlanma & Kaldıraç Riski',
        siklik: 'Sürekli / Aylık',
        mevzuatVeLimit: 'TFŞ Yönetmeliği Md. 6 (30.05.2025 değişikliği) | Dış kaynaklı mali yükümlülükler öz kaynağın %30\'unu aşamaz',
        gerekliVeriler: 'Kısa vadeli mali yükümlülük / dış finansman bakiyesi ve öz kaynak tutarı',
        neredenGirilir: 'Likidite Pozisyonu + Risk Paneli',
        hedefYol: '/risk/liquidity',
    },
    {
        id: 'TESLIMAT_BASKI',
        raporAdi: '30 Günlük Tahsisat & 12 Aylık Teslimat Baskısı',
        riskTuru: 'Tasarruf Havuzu & Tahsisat Riski',
        siklik: 'Haftalık / Aylık',
        mevzuatVeLimit: 'TFŞ Yönetmeliği Md. 20 Fon Havuzu Yönetimi | Planlanan tahsisat yükümlülüklerinin havuza oranlı takibi',
        gerekliVeriler: 'Sözleşme bazlı planlanan tahsisat tarihleri, gerçekleşen teslimatlar ve tasarruf dönemi birikim tutarları',
        neredenGirilir: 'Sözleşme Portföyü Excel Yükleme',
        hedefYol: '/risk/cockpit',
    },
    {
        id: 'IPTAL_CAYMA',
        raporAdi: 'Sözleşmeden Cayma / Ayrılma Oranı',
        riskTuru: 'Likidite & İtibar Riski',
        siklik: 'Aylık',
        mevzuatVeLimit: '6361 Sayılı Kanun Md. 39/A | İlk 14 gün cayma (organizasyon ücreti dahil iade) ve dönem içi ayrılma (birikim iadesi)',
        gerekliVeriler: 'Sözleşme iptal/fesih bayrağı, fesih tarihi, iade edilecek birikim ve organizasyon ücreti tutarları',
        neredenGirilir: 'Sözleşme Portföyü Excel + Stres Testleri',
        hedefYol: '/risk/scenarios',
    },
    {
        id: 'GRUP_VADE',
        raporAdi: 'Çekilişli Tasarruf Grubu & Vade / Taksit Limitleri',
        riskTuru: 'Ürün & Mevzuat Uyum Riski',
        siklik: 'Sürekli (Sözleşme Açılışında ve Aylık)',
        mevzuatVeLimit: 'Temmuz 2026 BDDK Düzenlemeleri | En düşük/yüksek taksit 1/3 kuralı, asgari 6 ay bekleme, vadenin %45\'inden erken tahsisat yasağı',
        gerekliVeriler: 'Grup türü (çekilişli / serbest çalışma grubu), en düşük/en yüksek taksit, toplam vade ve tahsisat ayı',
        neredenGirilir: 'Sözleşme Portföyü (Pre-Flight Kalite Denetimi)',
        hedefYol: '/risk/cockpit',
    },
    {
        id: 'KONSANTRASYON',
        raporAdi: 'Bölge, Şube, Vade, Tüzel ve Risk Grubu Yoğunlaşması',
        riskTuru: 'Konsantrasyon Riski',
        siklik: 'Aylık / Çeyreklik',
        mevzuatVeLimit: 'TFŞ Yönetmeliği Md. 15 & Aralık 2023 Değişikliği | Tek bölge/grup portföy payı alarm sınırı %30',
        gerekliVeriler: 'Müşteri segmenti (Gerçek/Tüzel), bölge, şube, vade grubu, VKN/TCKN ve sözleşme büyüklükleri',
        neredenGirilir: 'Sözleşme Portföyü & Risk Limitleri',
        hedefYol: '/risk/inventory',
    },
];

function RiskLiquidityPageContent() {
    const { showToast } = useToast();
    const [activeTab, setActiveTab] = useUrlTab(['lyo', 'balance', 'guide'] as const, 'lyo');
    const [loading, setLoading] = useState(true);
    const [positions, setPositions] = useState<LiquidityPositionRow[]>([]);
    const [weeklySummary, setWeeklySummary] = useState<WeeklySummary | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [guideSearch, setGuideSearch] = useState('');

    // Bilanço & Gerçek Öz Kaynak state
    const [balanceLoading, setBalanceLoading] = useState(false);
    const [balanceSaving, setBalanceSaving] = useState(false);
    const [balanceData, setBalanceData] = useState<any>(null);

    // Form Modal State
    const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<LiquidityPositionRow | null>(null);

    const todayIso = new Date().toISOString().split('T')[0];
    const [balanceForm, setBalanceForm] = useState({
        donemTarihi: todayIso,
        odenmisSermaye: '250000000',
        yedekAkceler: '35000000',
        gecmisYilKarZarar: '18000000',
        donemNetKarZarar: '12000000',
        sermayeBenzeriKrediler: '0',
        indirimKalemleri: '5000000',
        tasarrufFonHavuzu: '1850000000',
        bankaVeDisMaliYukumluluk: '45000000',
    });
    const [form, setForm] = useState({
        tarih: todayIso,
        nakit: '45000000',
        likit_varlik: '35000000',
        teslimat_yukumlulugu_30gun: '25000000',
        kisa_vadeli_yukumluluk: '10000000',
    });

    const loadPositions = useCallback(async () => {
        setLoading(true);
        try {
            const res = await riskApi.getLiquidityPositions(60);
            setPositions(Array.isArray(res?.positions) ? res.positions : []);
            setWeeklySummary(res?.weeklySummary || null);
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Likidite pozisyonları yüklenemedi.'), 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    const loadBalanceSheet = useCallback(async () => {
        setBalanceLoading(true);
        try {
            const res = await riskApi.getBalanceSheet();
            setBalanceData(res);
            if (res?.current) {
                setBalanceForm({
                    donemTarihi: res.current.donemTarihi || todayIso,
                    odenmisSermaye: String(res.current.odenmisSermaye ?? 0),
                    yedekAkceler: String(res.current.yedekAkceler ?? 0),
                    gecmisYilKarZarar: String(res.current.gecmisYilKarZarar ?? 0),
                    donemNetKarZarar: String(res.current.donemNetKarZarar ?? 0),
                    sermayeBenzeriKrediler: String(res.current.sermayeBenzeriKrediler ?? 0),
                    indirimKalemleri: String(res.current.indirimKalemleri ?? 0),
                    tasarrufFonHavuzu: String(res.current.tasarrufFonHavuzu ?? 0),
                    bankaVeDisMaliYukumluluk: String(res.current.bankaVeDisMaliYukumluluk ?? 0),
                });
            }
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Bilanço verileri yüklenemedi.'), 'error');
        } finally {
            setBalanceLoading(false);
        }
    }, [showToast, todayIso]);

    useEffect(() => {
        loadPositions();
        loadBalanceSheet();
    }, [loadPositions, loadBalanceSheet]);

    const handleSaveBalanceSheet = async (e: React.FormEvent) => {
        e.preventDefault();
        setBalanceSaving(true);
        try {
            const res = await riskApi.saveBalanceSheet({
                donemTarihi: balanceForm.donemTarihi,
                odenmisSermaye: Number(balanceForm.odenmisSermaye || 0),
                yedekAkceler: Number(balanceForm.yedekAkceler || 0),
                gecmisYilKarZarar: Number(balanceForm.gecmisYilKarZarar || 0),
                donemNetKarZarar: Number(balanceForm.donemNetKarZarar || 0),
                sermayeBenzeriKrediler: Number(balanceForm.sermayeBenzeriKrediler || 0),
                indirimKalemleri: Number(balanceForm.indirimKalemleri || 0),
                tasarrufFonHavuzu: Number(balanceForm.tasarrufFonHavuzu || 0),
                bankaVeDisMaliYukumluluk: Number(balanceForm.bankaVeDisMaliYukumluluk || 0),
            });
            setBalanceData(res);
            showToast('TFŞ Bilanço & Öz Kaynak verisi kaydedildi ve %3 / %200 / %30 rasyoları güncellendi.', 'success');
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Bilanço verisi kaydedilemedi.'), 'error');
        } finally {
            setBalanceSaving(false);
        }
    };

    const openNewEntry = () => {
        setForm({
            tarih: todayIso,
            nakit: '',
            likit_varlik: '',
            teslimat_yukumlulugu_30gun: '',
            kisa_vadeli_yukumluluk: '',
        });
        setIsEntryModalOpen(true);
    };

    const openEditEntry = (row: LiquidityPositionRow) => {
        setForm({
            tarih: String(row.tarih).slice(0, 10),
            nakit: String(row.nakit),
            likit_varlik: String(row.likit_varlik),
            teslimat_yukumlulugu_30gun: String(row.teslimat_yukumlulugu_30gun),
            kisa_vadeli_yukumluluk: String(row.kisa_vadeli_yukumluluk),
        });
        setIsEntryModalOpen(true);
    };

    const handleSaveEntry = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.tarih) {
            showToast('Lütfen pozisyon tarihini seçiniz.', 'warning');
            return;
        }
        setSaving(true);
        try {
            await riskApi.saveLiquidityPosition({
                tarih: form.tarih,
                nakit: Number(form.nakit || 0),
                likit_varlik: Number(form.likit_varlik || 0),
                teslimat_yukumlulugu_30gun: Number(form.teslimat_yukumlulugu_30gun || 0),
                kisa_vadeli_yukumluluk: Number(form.kisa_vadeli_yukumluluk || 0),
            });
            showToast('Günlük likidite pozisyonu kaydedildi ve LYO yeniden hesaplandı.', 'success');
            setIsEntryModalOpen(false);
            await loadPositions();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Likidite pozisyonu kaydedilemedi.'), 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await riskApi.deleteLiquidityPosition(deleteTarget.id);
            showToast('Likidite pozisyonu silindi.', 'success');
            setDeleteTarget(null);
            await loadPositions();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Kayıt silinemedi.'), 'error');
        }
    };

    const handleExportWeeklyBddk = async () => {
        try {
            const data = await riskApi.getBddkLyoReport();
            const XLSX = await import('xlsx');
            const wb = XLSX.utils.book_new();

            const statusLabel = (s: string) => {
                if (s === 'İHLAL' || s === 'RED' || s === 'IHLAL') return 'LİMİT İHLALİ (< %100)';
                if (s === 'BDDK_BILDIRIM') return 'BDDK BİLDİRİM EŞİĞİ (< %120)';
                if (s === 'ERKEN_UYARI' || s === 'YELLOW') return 'ERKEN UYARI (< %200)';
                if (s === 'VERI_YOK') return 'VERİ YOK';
                return 'MEVZUAT UYUMLU (>= %200)';
            };

            const summaryRow = [
                {
                    'Kurum Kodu': data.kurum_kodu,
                    'Rapor Kodu': data.rapor_kodu,
                    'Rapor Dönemi': data.rapor_donemi,
                    'Hesaplanan Gün Sayısı': data.gun_sayisi ?? (data.gunluk_detaylar?.length || 0),
                    'Haftalık Basit Aritmetik Ortalama LYO': `%${Number(data.haftalik_ortalama_lyo || 0).toFixed(2)}`,
                    'Asgari Yasal Sınır': '%100.00',
                    'Uyum Durumu': statusLabel(data.uyum_durumu),
                },
            ];
            const summarySheet = XLSX.utils.json_to_sheet(summaryRow);
            autoSizeWorksheetColumns(summarySheet, summaryRow);
            XLSX.utils.book_append_sheet(wb, summarySheet, 'Haftalık LYO Özeti');

            const detailRows = (data.gunluk_detaylar || []).map((row: any) => ({
                'Tarih': row.rapor_tarihi,
                'Kasa ve Serbest Katılım (TL)': Number(row.nakit || 0),
                'Likit Varlık ve Taksit/Org. Ücreti Tahsilatı (TL)': Number(row.likit_varlik || 0),
                'Toplam Nakit Girişi (TL)': Number(row.toplam_giris || 0),
                '30 Günlük Tahsisat / Teslimat Ödemesi (TL)': Number(row.teslimat_yukumlulugu_30gun || 0),
                'Kısa Vadeli Yükümlülük / Ayrılma İadesi (TL)': Number(row.kisa_vadeli_yukumluluk || 0),
                'Toplam Nakit Çıkışı (TL)': Number(row.toplam_cikis || 0),
                'Günlük LYO (%)': `%${Number(row.deger || 0).toFixed(2)}`,
                'Durum': statusLabel(row.durum),
            }));
            const detailSheet = XLSX.utils.json_to_sheet(detailRows);
            autoSizeWorksheetColumns(detailSheet, detailRows);
            XLSX.utils.book_append_sheet(wb, detailSheet, 'Günlük Pozisyonlar');

            XLSX.writeFile(wb, `BDDK BVTS Haftalık LYO Raporu - ${todayIso}.xlsx`);
            showToast('BDDK Haftalık LYO raporu indirildi.', 'success');
        } catch (err) {
            showToast(getUserErrorMessage(err, 'BDDK LYO raporu üretilemedi.'), 'error');
        }
    };

    const previewInflow = Number(form.nakit || 0) + Number(form.likit_varlik || 0);
    const previewOutflow = Number(form.teslimat_yukumlulugu_30gun || 0) + Number(form.kisa_vadeli_yukumluluk || 0);
    const previewLyo = previewOutflow > 0 ? (previewInflow / previewOutflow) * 100 : (previewInflow > 0 ? 999 : 0);

    const latestRow = positions[0] || null;
    const avgLyo = weeklySummary?.haftalik_ortalama_lyo ?? 0;

    const alertVariant =
        !weeklySummary || weeklySummary.gun_sayisi === 0
            ? 'info'
            : weeklySummary.uyum_durumu === 'IHLAL'
                ? 'error'
                : weeklySummary.uyum_durumu === 'BDDK_BILDIRIM' || weeklySummary.uyum_durumu === 'ERKEN_UYARI'
                    ? 'warning'
                    : 'success';

    const positionColumns: Column<LiquidityPositionRow>[] = [
        {
            key: 'tarih',
            header: 'Tarih',
            sortable: true,
            render: (row) => <DateDisplay value={row.tarih} className="font-semibold text-slate-900" />,
        },
        {
            key: 'nakit',
            header: 'Kasa & Serbest Katılım',
            sortable: true,
            align: 'right',
            render: (row) => <MoneyText value={row.nakit} className="text-slate-700" />,
        },
        {
            key: 'likit_varlik',
            header: 'Likit Varlık & Taksit / Org. Ücreti Tahsilatı',
            sortable: true,
            align: 'right',
            render: (row) => <MoneyText value={row.likit_varlik} className="text-slate-700" />,
        },
        {
            key: 'teslimat_yukumlulugu_30gun',
            header: '30 Günlük Tahsisat / Teslimat',
            sortable: true,
            align: 'right',
            render: (row) => <MoneyText value={row.teslimat_yukumlulugu_30gun} className="text-slate-700" />,
        },
        {
            key: 'kisa_vadeli_yukumluluk',
            header: 'Kısa Vadeli Yükümlülük & Ayrılma İadesi',
            sortable: true,
            align: 'right',
            render: (row) => <MoneyText value={row.kisa_vadeli_yukumluluk} className="text-slate-700" />,
        },
        {
            key: 'gunluk_lyo',
            header: 'Günlük LYO',
            sortable: true,
            align: 'right',
            render: (row) => (
                <span
                    className={`font-bold tabular-nums ${
                        row.gunluk_lyo < 100
                            ? 'text-red-700'
                            : row.gunluk_lyo < 200
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                    }`}
                >
                    %{row.gunluk_lyo.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
            ),
        },
        {
            key: 'risk_seviyesi',
            header: 'BDDK Durumu',
            align: 'center',
            render: (row) => (
                <StatusBadge
                    type="risk"
                    value={row.risk_seviyesi === 'RED' ? 'Kritik' : row.risk_seviyesi === 'YELLOW' ? 'Orta' : 'Düşük'}
                    size="sm"
                />
            ),
        },
        {
            key: 'actions',
            header: 'İşlemler',
            align: 'right',
            render: (row) => (
                <TableActions
                    items={[
                        { label: 'Düzenle', icon: Edit2, onClick: () => openEditEntry(row) },
                        { label: 'Sil', icon: Trash2, variant: 'danger', onClick: () => setDeleteTarget(row) },
                    ]}
                />
            ),
        },
    ];

    const guideColumns: Column<TfsReportingGuideRow>[] = [
        {
            key: 'raporAdi',
            header: 'Rapor / Gösterge',
            sortable: true,
            render: (row) => (
                <div>
                    <div className="font-bold text-slate-900">{row.raporAdi}</div>
                    <Badge variant="info" size="sm" className="mt-1">{row.riskTuru}</Badge>
                </div>
            ),
        },
        {
            key: 'siklik',
            header: 'Sıklık',
            sortable: true,
            render: (row) => <span className="text-xs font-medium text-slate-700">{row.siklik}</span>,
        },
        {
            key: 'mevzuatVeLimit',
            header: 'Mevzuat Dayanağı & Yasal Sınır',
            render: (row) => <span className="text-xs text-slate-600 leading-relaxed block max-w-xs">{row.mevzuatVeLimit}</span>,
        },
        {
            key: 'gerekliVeriler',
            header: 'Gerekli Kaynak Veriler (TFŞ)',
            render: (row) => <span className="text-xs text-slate-700 leading-relaxed block max-w-sm">{row.gerekliVeriler}</span>,
        },
        {
            key: 'neredenGirilir',
            header: 'Veri Girişi',
            align: 'right',
            render: (row) => (
                <Link href={row.hedefYol}>
                    <Button variant="secondary" size="sm">{row.neredenGirilir}</Button>
                </Link>
            ),
        },
    ];

    const filteredPositions = positions.filter((p) => {
        if (!searchTerm.trim()) return true;
        return String(p.tarih).includes(searchTerm.trim()) || p.bddk_mesaji.toLocaleLowerCase('tr-TR').includes(searchTerm.toLocaleLowerCase('tr-TR'));
    });

    const filteredGuide = TFS_REPORTING_GUIDE.filter((g) => {
        const q = guideSearch.trim().toLocaleLowerCase('tr-TR');
        if (!q) return true;
        return (
            g.raporAdi.toLocaleLowerCase('tr-TR').includes(q) ||
            g.riskTuru.toLocaleLowerCase('tr-TR').includes(q) ||
            g.gerekliVeriler.toLocaleLowerCase('tr-TR').includes(q) ||
            g.mevzuatVeLimit.toLocaleLowerCase('tr-TR').includes(q)
        );
    });

    if (loading) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title="Likidite ve Öz Kaynak"
                    subtitle="28.11.2025 RG 33091 haftalık LYO takibi, bilanço öz kaynak girişi ve veri şablonları"
                />
                <div className="py-16">
                    <LoadingState message="Likidite (LYO) verileri yükleniyor..." />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Likidite ve Öz Kaynak"
                subtitle="28.11.2025 RG 33091 haftalık LYO takibi, bilanço öz kaynak girişi ve veri şablonları"
                actions={
                    <SegmentedTabs
                        activeTab={activeTab}
                        onChange={(id) => setActiveTab(id as 'lyo' | 'balance' | 'guide')}
                        tabs={[
                            { id: 'lyo', label: 'Haftalık LYO', icon: Scale, count: positions.length },
                            { id: 'balance', label: 'Bilanço ve Öz Kaynak', icon: Landmark, count: balanceData?.history?.length || undefined },
                            { id: 'guide', label: 'Raporlama Rehberi', icon: BookOpen, count: TFS_REPORTING_GUIDE.length },
                        ]}
                    />
                }
            />

            {activeTab === 'lyo' && (
                <>
                    {weeklySummary?.alti_hafta_bildirim_zorunlu && (
                        <Alert
                            variant="error"
                            title="RG 33091 Madde 4 — 6 Haftalık %200 Erken Uyarı Sınırı Aşıldı"
                            description={`Haftalık basit aritmetik LYO ortalaması ardışık ${weeklySummary.ardisik_200_alti_hafta} haftadır %200 eşiğinin altındadır. Gerekçeler ve iyileştirme aksiyon planı BDDK'ya bildirilmelidir.`}
                        />
                    )}

                    <Alert
                        variant={alertVariant}
                        title={
                            weeklySummary && weeklySummary.gun_sayisi > 0
                                ? `Haftalık Ortalama LYO: %${avgLyo.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${weeklySummary.gun_sayisi} gün baz alındı)`
                                : 'Haftalık LYO Hesabı İçin Günlük Pozisyon Verisi Bekleniyor'
                        }
                        description={
                            weeklySummary?.bddk_uyari_mesaji ||
                            'Sağ üstten gün bazlı nakit, likit varlık (taksit ve organizasyon ücreti tahsilatları dahil) ve 30 günlük tahsisat yükümlülüklerini girerek haftalık BDDK ortalamasını hesaplayabilirsiniz.'
                        }
                        action={
                            <div className="flex flex-wrap gap-2">
                                <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadWeeklyLyoTemplate}>
                                    LYO Şablonu
                                </Button>
                                <Button variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={openNewEntry}>
                                    Pozisyon Gir
                                </Button>
                            </div>
                        }
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                        <StatCard
                            title="Haftalık Ortalama LYO"
                            value={`%${avgLyo.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            icon={Scale}
                            color={avgLyo < 100 ? 'red' : avgLyo < 200 ? 'amber' : 'emerald'}
                            infoTooltip="BDDK RG 33091 Tebliğ Md. 4 uyarınca son 7 günün basit aritmetik ortalamasıdır. Asgari sınır %100'dür."
                        />
                        <StatCard
                            title="Ardışık %200 Altı Hafta"
                            value={`${weeklySummary?.ardisik_200_alti_hafta ?? 0} / 6 Hafta`}
                            icon={CalendarClock}
                            color={(weeklySummary?.ardisik_200_alti_hafta ?? 0) >= 6 ? 'red' : (weeklySummary?.ardisik_200_alti_hafta ?? 0) >= 3 ? 'amber' : 'blue'}
                            infoTooltip="RG 33091 Md. 4: Haftalık LYO üst üste 6 hafta %200 altında kalırsa nedenleri BDDK'ya bildirilmelidir."
                        />
                        <StatCard
                            title="Yıllık %100 Altı İhlal Sayacı"
                            value={`${weeklySummary?.yillik_100_alti_ihlal_sayisi ?? 0} / 6 İhlal`}
                            icon={AlertTriangle}
                            color={(weeklySummary?.yillik_100_alti_ihlal_sayisi ?? 0) > 0 ? 'red' : 'emerald'}
                            subtext={`Kalan yıllık hak: ${weeklySummary?.yillik_kalan_ihlal_hakki ?? 6}`}
                            infoTooltip="Takvim yılı içinde LYO oranı %100 sınırının altına en fazla 6 kez düşebilir ve 2 hafta içinde giderilmelidir."
                        />
                        <StatCard
                            title="Son Günlük Giriş / Çıkış"
                            value={latestRow ? <MoneyText value={latestRow.toplam_giris} /> : '-'}
                            icon={ArrowUpRight}
                            color="purple"
                            subtext={latestRow ? `Çıkış: ₺${latestRow.toplam_cikis.toLocaleString('tr-TR')}` : undefined}
                            infoTooltip="Kasa + serbest katılım hesapları + 30 günlük taksit/organizasyon ücreti tahsilatları ve tahsisat ödemeleri"
                        />
                    </div>

                    <PageToolbar
                        searchPlaceholder="Tarih veya durum ara..."
                        searchValue={searchTerm}
                        onSearchChange={setSearchTerm}
                        onRefresh={loadPositions}
                        rightActions={
                            <div className="flex flex-wrap items-center gap-2">
                                <Button variant="secondary" leftIcon={<FileSpreadsheet size={16} />} onClick={downloadWeeklyLyoTemplate}>
                                    LYO Şablonu (.xlsx)
                                </Button>
                                <Button variant="secondary" leftIcon={<Upload size={16} />} onClick={() => setIsUploadModalOpen(true)}>
                                    Excel ile Yükle
                                </Button>
                                <Button variant="secondary" leftIcon={<Download size={16} />} onClick={handleExportWeeklyBddk}>
                                    BDDK BVTS LYO Raporu
                                </Button>
                                <Button variant="primary" leftIcon={<Plus size={16} />} onClick={openNewEntry}>
                                    Günlük Pozisyon Gir
                                </Button>
                            </div>
                        }
                    />

                    <DataTable
                        data={filteredPositions}
                        columns={positionColumns}
                        rowKey="id"
                        searchTerm={searchTerm}
                        onClearFilters={() => setSearchTerm('')}
                        paginated
                        itemsPerPage={10}
                        striped
                        emptyIcon={Scale}
                        emptyTitle="Henüz Likidite Pozisyonu Girilmedi"
                        emptyDescription="Günlük Pozisyon Gir butonunu veya LYO Excel Şablonunu kullanarak haftalık LYO hesabını başlatabilirsiniz."
                    />

                    {weeklySummary?.haftalik_seri && weeklySummary.haftalik_seri.length > 0 && (
                        <SectionCard
                            title="RG 33091 ISO Haftalık LYO Ortalamaları Serisi"
                            subtitle="Ardışık 6 hafta %200 erken uyarı ve yıllık azami 6 ihlal takibi için haftalık basit aritmetik ortalamalar"
                            icon={<CalendarClock size={18} className="text-slate-600" />}
                        >
                            <DataTable
                                data={weeklySummary.haftalik_seri}
                                rowKey="hafta"
                                paginated={false}
                                columns={[
                                    { key: 'hafta', header: 'ISO Hafta', width: '120px' },
                                    { key: 'baslangic', header: 'Hafta Başlangıcı', width: '140px' },
                                    { key: 'bitis', header: 'Hafta Bitişi', width: '140px' },
                                    { key: 'gun_sayisi', header: 'Gün Sayısı', align: 'center', width: '110px' },
                                    {
                                        key: 'ortalama_lyo',
                                        header: 'Haftalık Ortalama LYO',
                                        align: 'right',
                                        render: (w: any) => (
                                            <span className="font-bold tabular-nums">
                                                %{Number(w.ortalama_lyo).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        )
                                    },
                                    {
                                        key: 'durum',
                                        header: 'RG 33091 Durumu',
                                        align: 'center',
                                        render: (w: any) => (
                                            <StatusBadge
                                                type="risk"
                                                size="sm"
                                                value={w.durum === 'IHLAL' ? 'Kritik' : w.durum === 'UYUMLU' ? 'Düşük' : 'Orta'}
                                            />
                                        )
                                    }
                                ]}
                            />
                        </SectionCard>
                    )}
                </>
            )}

            {activeTab === 'balance' && (
                <div className="space-y-6">
                    <Alert
                        variant={balanceData?.dataCompleteness?.hasBalanceSheet ? 'success' : 'warning'}
                        title={
                            balanceData?.dataCompleteness?.hasBalanceSheet
                                ? `Aktif Bilanço Kaynağı: ${balanceData.current?.donemTarihi} (Gerçek Öz Kaynak Devrede)`
                                : 'Gerçek TFŞ Bilanço Verisi Girilmemiş'
                        }
                        description={
                            balanceData?.dataCompleteness?.hasBalanceSheet
                                ? '%3 Öz Kaynak Yeterlilik, %200 Finansman Limiti ve %30 Dış Mali Yükümlülük göstergeleri aşağıdaki gerçek bilanço ve tasarruf fon havuzu tutarlarından hesaplanmaktadır.'
                                : 'Gerçek bilanço kalemleri girilene kadar sistem nakit + likit varlık üzerinden yaklaşık hesaplama yapar. Kurumsal doğruluk için ödenmiş sermaye, yedekler ve tasarruf fon havuzunu kaydediniz.'
                        }
                        action={
                            <div className="flex flex-wrap gap-2">
                                <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadBalanceSheetTemplate}>
                                    Bilanço Excel Şablonu
                                </Button>
                                <Button variant="secondary" size="sm" leftIcon={<Upload size={14} />} onClick={() => setIsUploadModalOpen(true)}>
                                    Excel İle Yükle
                                </Button>
                            </div>
                        }
                    />

                    {balanceData?.previewKpis && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <StatCard
                                title="Öz Kaynak Yeterliliği (%3 Asgari)"
                                value={`%${Number(balanceData.previewKpis.OZKAYNAK_YETERLILIK?.deger ?? 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                icon={ShieldCheck}
                                color={balanceData.previewKpis.OZKAYNAK_YETERLILIK?.risk_seviyesi === 'RED' ? 'red' : balanceData.previewKpis.OZKAYNAK_YETERLILIK?.risk_seviyesi === 'YELLOW' ? 'amber' : 'emerald'}
                                subtext={balanceData.previewKpis.OZKAYNAK_YETERLILIK?.detay?.ozkaynak_kaynagi === 'GERCEK_BILANCO' ? 'Kaynak: Gerçek Bilanço' : 'Kaynak: Likidite Yedeği'}
                            />
                            <StatCard
                                title="Finansman Limiti (%200 Azami)"
                                value={`%${Number(balanceData.previewKpis.FINANSMAN_LIMITI?.deger ?? 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                icon={Scale}
                                color={balanceData.previewKpis.FINANSMAN_LIMITI?.risk_seviyesi === 'RED' ? 'red' : balanceData.previewKpis.FINANSMAN_LIMITI?.risk_seviyesi === 'YELLOW' ? 'amber' : 'blue'}
                                subtext={`Fon Havuzu + Öz Kaynak Tabanı`}
                            />
                            <StatCard
                                title="Dış Mali Yükümlülük (%30 Azami)"
                                value={`%${Number(balanceData.previewKpis.MALI_YUKUMLULUK_OZKAYNAK?.deger ?? 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                icon={Landmark}
                                color={balanceData.previewKpis.MALI_YUKUMLULUK_OZKAYNAK?.risk_seviyesi === 'RED' ? 'red' : balanceData.previewKpis.MALI_YUKUMLULUK_OZKAYNAK?.risk_seviyesi === 'YELLOW' ? 'amber' : 'purple'}
                                subtext={`TFŞ Yönetmeliği Md. 6 (30.05.2025)`}
                            />
                        </div>
                    )}

                    <SectionCard
                        title="TFŞ Bilanço, Öz Kaynak & Fon Havuzu Girişi"
                        subtitle="Ödenmiş sermaye (6361 SK min. 100M TL), yedekler, dönem kâr/zararı, tasarruf fon havuzu (Md. 20) ve dış mali yükümlülükler (Md. 6)"
                        icon={<Landmark size={18} className="text-primary" />}
                    >
                        <form onSubmit={handleSaveBalanceSheet} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-4 items-start">
                                <DatePicker
                                    label="Bilanço Dönem Tarihi"
                                    required
                                    value={balanceForm.donemTarihi}
                                    onChange={(date) => setBalanceForm({ ...balanceForm, donemTarihi: date })}
                                />
                                <FormInput
                                    label="Ödenmiş Sermaye (TL)"
                                    required
                                    type="number"
                                    step="0.01"
                                    value={balanceForm.odenmisSermaye}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, odenmisSermaye: e.target.value })}
                                />
                                <FormInput
                                    label="Yedek Akçeler (TL)"
                                    type="number"
                                    step="0.01"
                                    value={balanceForm.yedekAkceler}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, yedekAkceler: e.target.value })}
                                />
                                <FormInput
                                    label="Geçmiş Yıl Kâr / Zararı (TL)"
                                    type="number"
                                    step="0.01"
                                    value={balanceForm.gecmisYilKarZarar}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, gecmisYilKarZarar: e.target.value })}
                                />
                                <FormInput
                                    label="Dönem Net Kâr / Zararı (TL)"
                                    type="number"
                                    step="0.01"
                                    helperText="Organizasyon ücreti gelirleri ve işletme giderleri sonrası net sonuç"
                                    value={balanceForm.donemNetKarZarar}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, donemNetKarZarar: e.target.value })}
                                />
                                <FormInput
                                    label="Sermaye Benzeri Kalemler (TL)"
                                    type="number"
                                    step="0.01"
                                    value={balanceForm.sermayeBenzeriKrediler}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, sermayeBenzeriKrediler: e.target.value })}
                                />
                                <FormInput
                                    label="İndirilen Kalemler (TL)"
                                    type="number"
                                    step="0.01"
                                    helperText="Sermayeden indirilen kalemler toplamı"
                                    value={balanceForm.indirimKalemleri}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, indirimKalemleri: e.target.value })}
                                />
                                <FormInput
                                    label="Tasarruf Fon Havuzu (TL)"
                                    required
                                    type="number"
                                    step="0.01"
                                    helperText="Md. 20 — Ayrıştırılmış tasarruf birikim havuzu toplamı"
                                    value={balanceForm.tasarrufFonHavuzu}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, tasarrufFonHavuzu: e.target.value })}
                                />
                                <FormInput
                                    label="Dış Mali Yükümlülük (TL)"
                                    required
                                    type="number"
                                    step="0.01"
                                    helperText="Md. 6 — Öz kaynağın %30'u ile sınırlı banka ve dış finansman borcu"
                                    value={balanceForm.bankaVeDisMaliYukumluluk}
                                    onChange={(e) => setBalanceForm({ ...balanceForm, bankaVeDisMaliYukumluluk: e.target.value })}
                                />
                            </div>

                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <div className="text-xs font-semibold text-slate-500">Hesaplanan Net Öz Kaynak</div>
                                    <div className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                                        <MoneyText
                                            value={
                                                Number(balanceForm.odenmisSermaye || 0) +
                                                Number(balanceForm.yedekAkceler || 0) +
                                                Number(balanceForm.gecmisYilKarZarar || 0) +
                                                Number(balanceForm.donemNetKarZarar || 0) +
                                                Number(balanceForm.sermayeBenzeriKrediler || 0) -
                                                Number(balanceForm.indirimKalemleri || 0)
                                            }
                                        />
                                    </div>
                                </div>
                                <Button type="submit" variant="primary" isLoading={balanceSaving} leftIcon={<ShieldCheck size={16} />}>
                                    Bilanço Öz Kaynağını Kaydet ve Göstergeleri Güncelle
                                </Button>
                            </div>
                        </form>
                    </SectionCard>

                    <SectionCard
                        title="Dönemsel TFŞ Bilanço Geçmişi"
                        subtitle="Kaydedilmiş bilanço ve öz kaynak anlık görüntüleri"
                        icon={<FileSpreadsheet size={18} className="text-slate-600" />}
                    >
                        <DataTable
                            loading={balanceLoading}
                            data={Array.isArray(balanceData?.history) ? balanceData.history : []}
                            rowKey="donemTarihi"
                            paginated={false}
                            columns={[
                                { key: 'donemTarihi', header: 'Dönem', width: '120px' },
                                { key: 'odenmisSermaye', header: 'Ödenmiş Sermaye', align: 'right', render: (r: any) => <MoneyText value={r.odenmisSermaye} /> },
                                { key: 'hesaplananOzkaynak', header: 'Net Öz Kaynak', align: 'right', render: (r: any) => <MoneyText value={r.hesaplananOzkaynak} className="font-bold" /> },
                                { key: 'tasarrufFonHavuzu', header: 'Tasarruf Fon Havuzu', align: 'right', render: (r: any) => <MoneyText value={r.tasarrufFonHavuzu} /> },
                                { key: 'bankaVeDisMaliYukumluluk', header: 'Dış Mali Yükümlülük', align: 'right', render: (r: any) => <MoneyText value={r.bankaVeDisMaliYukumluluk} /> },
                                { key: 'guncelleyen', header: 'Güncelleyen', width: '160px' },
                            ]}
                        />
                    </SectionCard>
                </div>
            )}

            {activeTab === 'guide' && (
                <div className="space-y-6">
                    <div className="flex flex-wrap gap-2">
                        <Badge variant={balanceData?.dataCompleteness?.hasBalanceSheet ? 'success' : 'warning'} size="md">
                            {balanceData?.dataCompleteness?.hasBalanceSheet ? '✓ Gerçek Bilanço Öz Kaynak Girildi' : '! Gerçek Bilanço Verisi Eksik'}
                        </Badge>
                        <Badge variant={balanceData?.dataCompleteness?.hasCompleteWeeklyLyo ? 'success' : 'warning'} size="md">
                            {`7 Günlük LYO Serisi: ${balanceData?.dataCompleteness?.lyoDaysLast7 ?? 0} / 7 Gün`}
                        </Badge>
                        <Badge variant={(balanceData?.dataCompleteness?.activeContractsCount ?? 0) > 0 ? 'info' : 'warning'} size="md">
                            {`Aktif Sözleşme Portföyü: ${balanceData?.dataCompleteness?.activeContractsCount ?? 0} Sözleşme`}
                        </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <SectionCard
                            title="Haftalık LYO Veri Şablonu (Excel)"
                            subtitle="Kasa, katılım hesapları, beklenen taksit/organizasyon ücreti tahsilatları ve 30 günlük tahsisat yükümlülükleri"
                            icon={<FileSpreadsheet size={18} className="text-emerald-600" />}
                            actions={
                                <Button variant="primary" size="sm" leftIcon={<Download size={14} />} onClick={downloadWeeklyLyoTemplate}>
                                    Şablonu İndir
                                </Button>
                            }
                        />
                        <SectionCard
                            title="TFŞ Bilanço & Öz Kaynak Şablonu"
                            subtitle="Ödenmiş sermaye, yedekler, dönem kar/zararı, tasarruf fon havuzu (Md. 20) ve dış borç (Md. 6)"
                            icon={<Landmark size={18} className="text-amber-600" />}
                            actions={
                                <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadBalanceSheetTemplate}>
                                    Şablonu İndir
                                </Button>
                            }
                        />
                        <SectionCard
                            title="Sözleşme Portföyü Veri Şablonu (Excel)"
                            subtitle="NPL, DPD, çekilişli tasarruf grubu, erken teslimat, cayma/fesih ve yoğunlaşma raporları için"
                            icon={<FileSpreadsheet size={18} className="text-blue-600" />}
                            actions={
                                <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadContractPortfolioTemplate}>
                                    Şablonu İndir
                                </Button>
                            }
                        />
                    </div>

                    <PageToolbar
                        searchPlaceholder="Rapor adı, risk türü veya mevzuat ara..."
                        searchValue={guideSearch}
                        onSearchChange={setGuideSearch}
                    />

                    <DataTable
                        data={filteredGuide}
                        columns={guideColumns}
                        rowKey="id"
                        searchTerm={guideSearch}
                        onClearFilters={() => setGuideSearch('')}
                        paginated
                        itemsPerPage={10}
                        striped
                    />
                </div>
            )}

            <Modal
                isOpen={isEntryModalOpen}
                onClose={() => setIsEntryModalOpen(false)}
                title="Günlük Likidite (LYO) Pozisyonu Girişi"
                size="lg"
                isBusy={saving}
                footer={
                    <ModalFooter
                        onCancel={() => setIsEntryModalOpen(false)}
                        submitText="Kaydet ve LYO Hesapla"
                        submitType="submit"
                        submitForm="liquidity-entry-form"
                        loading={saving}
                    />
                }
            >
                <form id="liquidity-entry-form" onSubmit={handleSaveEntry} className="space-y-4">
                    <DatePicker
                        label="Pozisyon Tarihi"
                        required
                        value={form.tarih}
                        onChange={(date) => setForm({ ...form, tarih: date })}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 items-start">
                        <FormInput
                            label="Kasa & Katılım Hesapları (TL)"
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            helperText="Kasa mevcudu ve anında nakde çevrilebilir katılım bankası cari hesapları"
                            value={form.nakit}
                            onChange={(e) => setForm({ ...form, nakit: e.target.value })}
                        />
                        <FormInput
                            label="Likit Varlık & 30G Tahsilatlar (TL)"
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            helperText="Katılım hesapları ile 30 gün içinde vadesi dolacak beklenen taksit ve organizasyon ücreti girişleri"
                            value={form.likit_varlik}
                            onChange={(e) => setForm({ ...form, likit_varlik: e.target.value })}
                        />
                        <FormInput
                            label="30G Tahsisat / Teslimatlar (TL)"
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            helperText="Önümüzdeki 30 günde tasarruf sahiplerine ödenecek finansman tahsisat ve birikim teslimatları"
                            value={form.teslimat_yukumlulugu_30gun}
                            onChange={(e) => setForm({ ...form, teslimat_yukumlulugu_30gun: e.target.value })}
                        />
                        <FormInput
                            label="Kısa Vadeli Yükümlülük & İadeler (TL)"
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            helperText="Sözleşmeden cayma/ayrılma birikim iadeleri ve 30 gün vadeli diğer borç ve gider ödemeleri"
                            value={form.kisa_vadeli_yukumluluk}
                            onChange={(e) => setForm({ ...form, kisa_vadeli_yukumluluk: e.target.value })}
                        />
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="text-xs font-semibold text-slate-500">Anlık LYO Önizleme</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                                Giriş: <MoneyText value={previewInflow} className="font-semibold text-slate-800" /> | Çıkış:{' '}
                                <MoneyText value={previewOutflow} className="font-semibold text-slate-800" />
                            </div>
                        </div>
                        <div className="text-right">
                            <div
                                className={`text-2xl font-bold tabular-nums ${
                                    previewLyo < 100
                                        ? 'text-red-700'
                                        : previewLyo < 200
                                            ? 'text-amber-700'
                                            : 'text-emerald-700'
                                }`}
                            >
                                %{previewLyo.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div className="text-xs font-medium text-slate-500">
                                {previewLyo < 100
                                    ? 'Kritik İhlal (< %100)'
                                    : previewLyo < 120
                                        ? 'BDDK Bildirim Eşiği (< %120)'
                                        : previewLyo < 200
                                            ? 'Erken Uyarı (< %200)'
                                            : 'Sağlıklı (>= %200)'}
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <DataUploadModal
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                onSuccess={loadPositions}
            />

            <ConfirmModal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title="Likidite Pozisyonunu Sil"
                message="Seçili tarihe ait günlük likidite pozisyonu silinecek ve haftalık LYO ortalaması yeniden hesaplanacaktır. Devam edilsin mi?"
                confirmText="Evet, Sil"
                type="danger"
            />
        </div>
    );
}

export default function RiskLiquidityPage() {
    return (
        <RequireRole allowedRoles={['RISK_ANALYST', 'RISK_MANAGER', 'RISK_ADMIN', 'RISK_UZMANI', 'RISK_YONETICISI', 'ADMIN', 'SUPER_ADMIN']}>
            <RiskLiquidityPageContent />
        </RequireRole>
    );
}
