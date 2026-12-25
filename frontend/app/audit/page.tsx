'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity } from 'lucide-react';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip as GrafikImleci, XAxis, YAxis } from 'recharts';
import AuditActionCards from '@/components/audit/AuditActionCards';
import IslerimKarti from '@/components/shared/IslerimKarti';
import RiskHeatmap from '@/components/audit/RiskHeatmap';
import PanelListesi from '@/components/panel/PanelListesi';
import RiskDagilimi from '@/components/panel/RiskDagilimi';
import GrafikIpucu from '@/components/shared/GrafikIpucu';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DashboardWidget from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import { auditApi, type AuditableUnit } from '@/lib/audit-api';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { acikDurumlar, bulguListesi, SONUCLANMIS } from '@/lib/finding-status';
import { useGrafik } from '@/lib/grafik';
import { oran, panelApi, type DenetimPaneli } from '@/lib/panel';

const TUM_YILLAR = 'Tümü';

export default function AuditDashboard() {
    const router = useRouter();
    const { showToast } = useToast();
    const grafik = useGrafik();
    const [panel, setPanel] = useState<DenetimPaneli | null>(null);
    const [birimler, setBirimler] = useState<AuditableUnit[]>([]);
    const [yil, setYil] = useState<string>(TUM_YILLAR);
    const [okundu, setOkundu] = useState('');
    const [hata, setHata] = useState(false);
    const secilenYil = yil === TUM_YILLAR ? undefined : Number(yil);

    const yukle = useCallback(async () => {
        try {
            const [p, b] = await Promise.all([panelApi.denetim(yil === TUM_YILLAR ? undefined : Number(yil)), auditApi.getAuditableUnits()]);
            setPanel(p);
            setBirimler(b?.items ?? b ?? []);
            setOkundu(formatDateTime(new Date()));
            setHata(false);
        } catch (e) {
            setHata(true);
            showToast(getUserErrorMessage(e, 'Panel yüklenemedi.'), 'error');
        }
    }, [yil, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    if (!panel) return hata ? <EmptyState variant="error" title="Panel yüklenemedi" action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;
    const g = panel.gostergeler;

    return (
        <div className="space-y-6">
            <PageToolbar noSearch onRefresh={yukle} leftActions={<p className="text-sm font-medium text-slate-500">Son güncelleme: {okundu}</p>} />

            <DashboardWidget widgetType="actions" variant="transparent"><AuditActionCards sayilar={panel.aksiyonlar} /></DashboardWidget>

            <IslerimKarti modul="audit" isler={panel.isler} />

            <DashboardWidget
                widgetType="metrics" variant="transparent"
                sag={<div className="w-40"><CustomSelect value={yil} onChange={v => setYil(v as string)} options={[{ value: TUM_YILLAR, label: 'Tüm Yıllar' }, ...panel.yillar.map(y => ({ value: String(y), label: String(y) }))]} /></div>}
            >
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <StatCard title="Tamamlanan Denetim" value={oran(g.bitenDenetim, g.denetim)} subtext={!g.denetim ? undefined : `${g.denetim} denetimden ${g.bitenDenetim}`} tone="success" href="/audit/audits?status=Tamamland%C4%B1" infoTooltip="Taslak ve iptal edilen denetimler sayılmaz" />
                    <StatCard title="Sonuçlanan Bulgu" value={oran(g.sonuclananBulgu, g.bulgu)} subtext={!g.bulgu ? undefined : `${g.bulgu} bulgudan ${g.sonuclananBulgu}`} tone="success" href={bulguListesi(SONUCLANMIS, { yil: secilenYil })} infoTooltip="Kapatılan, denetimde giderilen ve riski kabul edilen bulgular; taslaklar sayılmaz" />
                    <StatCard title="Açık Kritik ve Yüksek Bulgu" value={g.oncelikli} tone="danger" href={bulguListesi(acikDurumlar, { risk: ['Kritik', 'Yüksek'], yil: secilenYil })} />
                    <StatCard olcu title="Ortalama Denetim Süresi" value={g.ortalamaSure === null ? '-' : `${g.ortalamaSure} iş günü`} infoTooltip="Tamamlanan denetimlerin saha başlangıcından bitişine kadar geçen iş günü" />
                </div>
            </DashboardWidget>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <RiskDagilimi baslik="Bulguların Risk Dağılımı" sayilar={g.risk} toplamAdi="Toplam bulgu" yol={r => bulguListesi(acikDurumlar.concat(SONUCLANMIS), { risk: [r], yil: secilenYil })} />
                <DashboardWidget widgetType="trend" title={`${panel.grafikYili} Yılı Bulguları`} className="lg:col-span-2">
                    {panel.aylik.some(a => a.acilan || a.sonuclanan) ? (
                        <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={panel.aylik} margin={{ top: 10, right: 0, left: -20, bottom: 0 }} barGap={2}>
                                <XAxis dataKey="ay" axisLine={false} tickLine={false} tick={grafik.eksenYazisi} />
                                <YAxis axisLine={false} tickLine={false} tick={grafik.eksenYazisi} allowDecimals={false} />
                                <GrafikImleci cursor={{ fill: grafik.imlec }} content={({ active, payload, label }) => (active && payload?.length ? <GrafikIpucu baslik={label} satirlar={payload.map(p => ({ ad: String(p.name), deger: String(p.value) }))} /> : null)} />
                                <Legend iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="acilan" name="Açılan" fill={grafik.info} radius={[4, 4, 0, 0]} maxBarSize={18} cursor="pointer" onClick={() => router.push(bulguListesi(acikDurumlar.concat(SONUCLANMIS), { yil: panel.grafikYili }))} />
                                <Bar dataKey="sonuclanan" name="Sonuçlanan" fill={grafik.success} radius={[4, 4, 0, 0]} maxBarSize={18} cursor="pointer" onClick={() => router.push(bulguListesi(SONUCLANMIS))} />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : <EmptyState variant="minimal" title="Bu yıl açılan ya da sonuçlanan bulgu yok" className="flex-1" />}
                </DashboardWidget>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <RiskHeatmap units={birimler} yol="/audit/universe" />
                <PanelListesi
                    tur="findings" yol="/audit/findings" kayitlar={panel.sonBulgular} bos="Bulgu yok"
                    satir={b => ({ id: b.id, href: `/audit/findings/${b.id}`, code: b.code ?? undefined, title: b.title, subtitle: [b.department, b.dueDate && `Termin: ${formatDate(b.dueDate)}`].filter(Boolean).join(' · '), status: b.status })}
                />
            </div>

            {panel.islemler && (
                <PanelListesi
                    tur="activities" yol="/audit/logs" kayitlar={panel.islemler} bos="İşlem kaydı yok" className="!h-auto"
                    satir={i => ({ id: i.id, icon: <Activity size={16} className="text-slate-400" />, title: i.islem, subtitle: [i.user || 'Sistem', i.details].filter(Boolean).join(' · '), rightContent: <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(i.date)}</span> })}
                />
            )}
        </div>
    );
}
