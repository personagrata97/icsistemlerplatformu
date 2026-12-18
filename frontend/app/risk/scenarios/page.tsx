'use client';
import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api-client';
import { riskApi } from '@/lib/risk-api';
import { TFS_KPI_GUIDE } from '@/lib/risk-tfs-guide';
import { PlayCircle, AlertTriangle, CheckCircle, BarChart3, RefreshCw } from 'lucide-react';
import { clsx } from 'clsx';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { RiskLogger } from '@/lib/risk-logger';
import { useToast } from '@/components/Toast';
import PageHeader from '@/components/ui/PageHeader';
import SectionCard from '@/components/ui/SectionCard';
import DataTable from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import RequireRole from '@/components/auth/RequireRole';
import { getUserErrorMessage } from '@/lib/error-utils';

// Senaryo parametreleri — backend ScenarioParameters tipiyle uyumlu
const scenarios = [
    {
        code: 'BAZ',
        title: 'Baz Senaryo',
        description: 'Mevcut ekonomik koşulların devam ettiği varsayımı.',
        params: {
            iptal_artis: 0,
            gecikme_artis: 0,
            teslimat_artis: 0,
            likidite_dusus: 0,
        },
        displayParams: { iptal: '%0', gecikme: '%0', teslimat: '%0', likidite: '%0' },
        color: 'bg-blue-50 border-blue-200',
        iconColor: 'text-blue-600',
    },
    {
        code: 'OLUMSUZ',
        title: 'Olumsuz Senaryo',
        description: 'Ekonomik daralma ve yüksek volatilite koşulları.',
        params: {
            iptal_artis: 0.20,
            gecikme_artis: 0.15,
            teslimat_artis: 0.10,
            likidite_dusus: 0.12,
        },
        displayParams: { iptal: '%+20', gecikme: '%+15', teslimat: '%+10', likidite: '%-12' },
        color: 'bg-red-50 border-red-200',
        iconColor: 'text-red-600',
    },
    {
        code: 'OLUMLU',
        title: 'Olumlu Senaryo',
        description: 'Ekonomik büyüme ve iyileşme beklentisi.',
        params: {
            iptal_artis: -0.10,
            gecikme_artis: -0.08,
            teslimat_artis: -0.05,
            likidite_dusus: -0.12,
        },
        displayParams: { iptal: '%-10', gecikme: '%-8', teslimat: '%-5', likidite: '%+12' },
        color: 'bg-green-50 border-green-200',
        iconColor: 'text-green-600',
    },
];

function ScenariosPageContent() {
    const { showToast } = useToast();
    const [running, setRunning] = useState(false);
    const [runningCode, setRunningCode] = useState<string | null>(null);
    const [lastRun, setLastRun] = useState<Date | null>(null);
    const [compareLoading, setCompareLoading] = useState(true);
    const [compareRows, setCompareRows] = useState<any[]>([]);
    const [bilancoKaynagi, setBilancoKaynagi] = useState<string>('LIKIDITE_FALLBACK');
    const router = useRouter();

    const loadComparison = useCallback(async () => {
        setCompareLoading(true);
        try {
            const res = await riskApi.compareScenarios();
            setCompareRows(Array.isArray(res?.rows) ? res.rows : []);
            setBilancoKaynagi(res?.bilanco_kaynagi || 'LIKIDITE_FALLBACK');
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Karşılaştırmalı stres testi verisi alınamadı.'), 'error');
        } finally {
            setCompareLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadComparison();
    }, [loadComparison]);

    const handleRunAll = async () => {
        try {
            setRunning(true);

            RiskLogger.addLog({
                action: 'Senaryo Başlatıldı',
                description: 'Tüm risk senaryoları (BAZ, OLUMSUZ, OLUMLU) tetiklendi.',
                module: 'Risk',
                user: 'Risk Yönetimi',
                details: {
                    status: 'Başlatılıyor',
                    triggeredBy: 'Manual',
                    timestamp: new Date().toISOString(),
                    senaryolar: scenarios.map(s => s.code),
                }
            });

            const result = await apiClient.runAllScenarios();
            setLastRun(result.tarih ? new Date(result.tarih) : new Date());

            RiskLogger.addLog({
                action: 'Senaryo Tamamlandı',
                description: 'Tüm risk senaryoları başarıyla hesaplandı ve kaydedildi.',
                module: 'Risk',
                user: 'Risk Yönetimi',
                details: {
                    status: 'Tamamlandı',
                    scenariosRun: ['BAZ', 'OLUMSUZ', 'OLUMLU'],
                    message: result.message,
                }
            });

            showToast('Tüm senaryolar başarıyla çalıştırıldı!', 'success');

            // 2 saniye bekle, sonra cockpit'e yönlendir
            await new Promise(resolve => setTimeout(resolve, 2000));
            router.push('/risk/cockpit');
        } catch (error) {
            console.error('Senaryolar çalıştırılamadı:', error);
            RiskLogger.addLog({
                action: 'Senaryo Hatası',
                description: 'Senaryo çalıştırılırken hata oluştu.',
                module: 'Risk',
                user: 'Risk Yönetimi',
                details: { error: String(error) }
            });
            showToast(getUserErrorMessage(error, 'Senaryo çalıştırma hatası! Backend bağlantısını kontrol edin.'), 'error');
        } finally {
            setRunning(false);
            setRunningCode(null);
        }
    };

    return (
        <div className="space-y-8">
            <PageHeader
                title="Stres Testi ve Senaryo Analizleri"
                subtitle="Baz, Olumsuz ve Şiddetli Stres Senaryo Simülasyonları"
            />

            <SectionCard
                title="Tüm Senaryoları Çalıştır"
                subtitle="Tüm risk motorları seçili parametrelerle yeniden hesaplanacak ve yeni risk skorları üretilecektir. Bu işlem birkaç saniye sürebilir."
                icon={<PlayCircle size={16} />}
                compact
                actions={
                    <Button
                        onClick={handleRunAll}
                        isLoading={running}
                        leftIcon={<PlayCircle size={16} />}
                    >
                        Analizi Başlat
                    </Button>
                }
            >
                {lastRun && (
                    <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5 tabular-nums">
                        <CheckCircle className="w-4 h-4" />
                        Son çalıştırma: {lastRun.toLocaleTimeString('tr-TR')}
                    </p>
                )}
            </SectionCard>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {scenarios.map((s) => (
                    <div key={s.code} className={clsx('card border', s.color)}>
                        <div className="flex items-start justify-between mb-4">
                            <div>
                                <h3 className="font-bold text-lg text-gray-900">{s.title}</h3>
                                <span className="text-[10px] tabular-nums font-bold text-gray-400 uppercase tracking-widest">{s.code}</span>
                            </div>
                            <AlertTriangle className={clsx('w-6 h-6', s.iconColor)} />
                        </div>

                        <p className="text-sm text-gray-600 mb-6 min-h-[40px]">
                            {s.description}
                        </p>

                        <div className="space-y-3 bg-white/50 p-4 rounded-lg">
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">İptal Artışı:</span>
                                <span className="font-semibold">{s.displayParams.iptal}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Gecikme Artışı:</span>
                                <span className="font-semibold">{s.displayParams.gecikme}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Teslimat Baskısı:</span>
                                <span className="font-semibold">{s.displayParams.teslimat}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Likidite Değişimi:</span>
                                <span className="font-semibold">{s.displayParams.likidite}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <SectionCard
                title="Çoklu Senaryo Karşılaştırmalı Stres Matrisi (Baz / Ilımlı / Ağır)"
                subtitle="Yüksek enflasyon, erken cayma/ayrılma dalgası ve tahsilat yavaşlamasının 16 TFŞ risk göstergesi üzerindeki karşılaştırmalı şok etkisi"
                icon={<BarChart3 size={18} className="text-primary" />}
                actions={
                    <div className="flex items-center gap-2">
                        <Badge variant={bilancoKaynagi === 'GERCEK_BILANCO' ? 'success' : 'warning'} size="sm">
                            {bilancoKaynagi === 'GERCEK_BILANCO' ? 'Kaynak: Gerçek Bilanço' : 'Kaynak: Likidite Yedeği'}
                        </Badge>
                        <Button variant="secondary" size="sm" leftIcon={<RefreshCw size={14} />} onClick={loadComparison} isLoading={compareLoading}>
                            Matrisi Yenile
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <Alert
                        variant="info"
                        title="Konjonktürel TFŞ Stres Parametreleri"
                        description="Ilımlı Stres: İptal +%15, Gecikme +%15, Teslimat +%15, Likidite -%10 | Ağır Stres: İptal +%30, Gecikme +%35, Teslimat +%30, Likidite -%25."
                    />
                    <DataTable
                        loading={compareLoading}
                        data={compareRows}
                        rowKey="kpi_kodu"
                        paginated={false}
                        columns={[
                            {
                                key: 'kpi_kodu',
                                header: 'TFŞ Risk Göstergesi',
                                render: (r: any) => {
                                    const guide = TFS_KPI_GUIDE[r.kpi_kodu];
                                    return (
                                        <div>
                                            <div className="font-bold text-slate-900">{guide?.label || r.kpi_kodu}</div>
                                            <div className="text-[11px] text-slate-500">{guide?.conjuncturalImpact || '-'}</div>
                                        </div>
                                    );
                                }
                            },
                            {
                                key: 'baz',
                                header: 'Baz',
                                align: 'right',
                                width: '115px',
                                render: (r: any) => (
                                    <span className="font-semibold tabular-nums">
                                        {r.kpi_kodu === 'TESLIMAT_YUKUMLULUGU'
                                            ? `₺${Number(r.baz?.deger || 0).toLocaleString('tr-TR')}`
                                            : r.kpi_kodu === 'VADE_SINIRI_MEVZUAT_UYUM'
                                                ? Number(r.baz?.deger || 0)
                                                : `%${Number(r.baz?.deger || 0).toFixed(2)}`}
                                    </span>
                                )
                            },
                            {
                                key: 'ilimli',
                                header: 'Ilımlı Stres',
                                align: 'right',
                                width: '125px',
                                render: (r: any) => (
                                    <span className="font-semibold tabular-nums text-amber-700">
                                        {r.kpi_kodu === 'TESLIMAT_YUKUMLULUGU'
                                            ? `₺${Number(r.ilimli?.deger || 0).toLocaleString('tr-TR')}`
                                            : r.kpi_kodu === 'VADE_SINIRI_MEVZUAT_UYUM'
                                                ? Number(r.ilimli?.deger || 0)
                                                : `%${Number(r.ilimli?.deger || 0).toFixed(2)}`}
                                    </span>
                                )
                            },
                            {
                                key: 'agir',
                                header: 'Ağır Stres',
                                align: 'right',
                                width: '125px',
                                render: (r: any) => (
                                    <span className="font-bold tabular-nums text-red-700">
                                        {r.kpi_kodu === 'TESLIMAT_YUKUMLULUGU'
                                            ? `₺${Number(r.agir?.deger || 0).toLocaleString('tr-TR')}`
                                            : r.kpi_kodu === 'VADE_SINIRI_MEVZUAT_UYUM'
                                                ? Number(r.agir?.deger || 0)
                                                : `%${Number(r.agir?.deger || 0).toFixed(2)}`}
                                    </span>
                                )
                            },
                            {
                                key: 'delta_agir',
                                header: 'Şok Farkı',
                                align: 'right',
                                width: '110px',
                                render: (r: any) => (
                                    <span className="text-xs font-semibold tabular-nums text-slate-600">
                                        {Number(r.delta_agir) > 0 ? `+${r.delta_agir}` : r.delta_agir}
                                    </span>
                                )
                            },
                            {
                                key: 'en_kritik_seviye',
                                header: 'En Kritik Seviye',
                                align: 'center',
                                width: '130px',
                                render: (r: any) => (
                                    <StatusBadge
                                        type="risk"
                                        size="sm"
                                        value={r.en_kritik_seviye === 'RED' ? 'Kritik' : r.en_kritik_seviye === 'YELLOW' ? 'Orta' : 'Düşük'}
                                    />
                                )
                            }
                        ]}
                    />
                </div>
            </SectionCard>
        </div>
    );
}

export default function ScenariosPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST', 'RISK_YONETICISI', 'RISK_UZMANI', 'SUPER_ADMIN', 'SYSTEM_ADMIN']}>
            <ScenariosPageContent />
        </RequireRole>
    );
}
