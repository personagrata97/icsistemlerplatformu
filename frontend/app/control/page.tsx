'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, ClipboardCheck, Clock, FileText, RotateCcw } from 'lucide-react';
import PanelListesi from '@/components/panel/PanelListesi';
import RiskDagilimi from '@/components/panel/RiskDagilimi';
import { useToast } from '@/components/Toast';
import ActionCards from '@/components/ui/ActionCards';
import CustomSelect from '@/components/ui/CustomSelect';
import DashboardWidget from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import { formatDate, formatDateTime } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { oran, panelApi, type KontrolPaneli } from '@/lib/panel';

const TUM_YILLAR = 'Tümü';
const eksiklikler = (suzgec: Record<string, string>) => `/control/deficiencies?${new URLSearchParams(suzgec)}`;

export default function ControlDashboard() {
    const { showToast } = useToast();
    const [panel, setPanel] = useState<KontrolPaneli | null>(null);
    const [yil, setYil] = useState<string>(TUM_YILLAR);
    const [okundu, setOkundu] = useState('');
    const [hata, setHata] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setPanel(await panelApi.kontrol(yil === TUM_YILLAR ? undefined : Number(yil)));
            setOkundu(formatDateTime(new Date()));
            setHata(false);
        } catch (e) {
            setHata(true);
            showToast(getUserErrorMessage(e, 'Panel yüklenemedi.'), 'error');
        }
    }, [yil, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    if (!panel) return hata ? <EmptyState variant="error" title="Panel yüklenemedi" action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;
    const { aksiyonlar: a, gostergeler: g } = panel;

    return (
        <div className="space-y-6">
            <PageToolbar noSearch onRefresh={yukle} leftActions={<p className="text-sm font-medium text-slate-500">Son güncelleme: {okundu}</p>} />

            <DashboardWidget widgetType="actions" variant="transparent">
                <ActionCards kartlar={[
                    { ad: 'Test Edilecek Kontroller', aciklama: 'Yürürlükte olup bu yıl test edilmeyen kontroller', sayi: a.denenmeyen, yol: '/control/inventory?test=Bekleyen', anlam: 'warning', Ikon: ClipboardCheck },
                    { ad: 'Bekleyen Öz Değerlendirmeler', aciklama: 'İç kontrolün inceleyeceği birim formları', sayi: a.ozDegerlendirme, yol: '/control/rcsa', anlam: 'warning', Ikon: Clock },
                    { ad: 'Uzlaşılamayan Eksiklikler', aciklama: 'Uyuşmazlıkta ya da üst yönetim değerlendirmesinde', sayi: a.uyusmaz, yol: eksiklikler({ durum: 'Uyuşmazlık,Üst Yönetim Değerlendirmesinde' }), anlam: 'warning', Ikon: RotateCcw },
                    { ad: 'Aksiyon Bekleyen Eksiklikler', aciklama: 'Birimin aksiyonu başlatması beklenen eksiklikler', sayi: a.aksiyonBekleyen, yol: eksiklikler({ durum: 'Taslak,Açık,Uzlaşıldı,Tebliğ Edildi' }), anlam: 'warning', Ikon: FileText },
                    {
                        ad: 'Aksiyon Takibi', sayi: a.geciken + a.yaklasan, yol: eksiklikler({ termin: 'Geciken,Yaklaşan' }), anlam: 'warning', Ikon: AlertTriangle, vurgu: a.geciken ? `${a.geciken} Geciken` : undefined,
                        aciklama: a.yaklasan ? `${a.yaklasan} eksikliğin vadesi 15 gün içinde` : a.geciken ? '' : 'Geciken ya da vadesi yaklaşan aksiyon yok',
                    },
                    { ad: 'Doğrulama Bekleyenler', aciklama: 'Birimin gönderdiği kanıtı incelenecek eksiklikler', sayi: a.kanit, yol: eksiklikler({ kanit: 'İnceleme Bekleyen' }), anlam: 'warning', Ikon: CheckCircle },
                ]} />
            </DashboardWidget>

            <DashboardWidget
                widgetType="metrics" variant="transparent"
                sag={<div className="w-40"><CustomSelect value={yil} onChange={v => setYil(v as string)} options={[{ value: TUM_YILLAR, label: 'Tüm Yıllar' }, ...panel.yillar.map(y => ({ value: String(y), label: String(y) }))]} /></div>}
            >
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                        <StatCard title="Yapılan Kontrol Testi" value={g.test} href="/control/testing" />
                        <StatCard title="Etkin Bulunan Kontrol Testi" value={oran(g.etkin, g.test)} subtext={!g.test ? undefined : `${g.test} testten ${g.etkin}`} tone="success" href="/control/testing" />
                        <StatCard title="Doğrulanan Öz Değerlendirme" value={oran(g.dogrulanan, g.beyan)} subtext={!g.beyan ? undefined : `${g.beyan} formdan ${g.dogrulanan}`} tone="success" href="/control/rcsa" />
                        <StatCard title="Açık Kritik ve Yüksek Eksiklik" value={g.risk.Kritik + g.risk['Yüksek']} tone="danger" href={eksiklikler({ risk: 'Kritik,Yüksek' })} />
                    </div>
                    <RiskDagilimi baslik="Açık Eksikliklerin Risk Dağılımı" sayilar={g.risk} toplamAdi="Açık eksiklik" yol={r => eksiklikler({ risk: r })} />
                </div>
            </DashboardWidget>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <PanelListesi
                    tur="audits" baslik="Son Kontrol Testleri" yol="/control/testing" kayitlar={panel.sonTestler} bos="Kontrol testi yok"
                    satir={t => ({ id: t.id, code: t.kod, title: t.baslik, subtitle: formatDate(t.testDate), status: t.sonuc })}
                />
                <PanelListesi
                    tur="findings" baslik="Açık Eksiklikler" yol="/control/deficiencies" kayitlar={panel.sonEksiklikler} bos="Açık eksiklik yok"
                    satir={e => ({ id: e.id, href: eksiklikler({ id: e.id }), code: e.code ?? undefined, title: e.title, subtitle: [e.birim, e.dueDate && `Termin: ${formatDate(e.dueDate)}`].filter(Boolean).join(' · '), status: e.status })}
                />
            </div>
        </div>
    );
}
