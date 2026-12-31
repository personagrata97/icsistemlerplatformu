'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, ClipboardCheck, Clock, FileCheck, MessageSquare } from 'lucide-react';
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
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EKSIKLIK_ADI, SONUC_ADI } from '@/lib/kontrol';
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
                    { ad: 'Testi Geciken Kontroller', aciklama: 'Test tarihi geçmiş, yürürlükteki kontroller', sayi: a.testiGeciken, yol: '/control/inventory?test=GECIKEN', anlam: 'danger', Ikon: ClipboardCheck },
                    { ad: 'Onay Bekleyen Testler', aciklama: 'Testi yapanın onaya gönderdiği testler', sayi: a.onaydakiTest, yol: '/control/testing?durum=ONAYDA', anlam: 'warning', Ikon: Clock },
                    { ad: 'Karar Bekleyen Eksiklikler', aciklama: 'Birimin yanıtladığı ya da üst yönetime sunulan', sayi: a.yanitlanan, yol: eksiklikler({ durum: 'YANITLANDI,UST_YONETIMDE' }), anlam: 'warning', Ikon: MessageSquare },
                    { ad: 'Onay Bekleyen Öz Değerlendirmeler', aciklama: 'Birimlerin doldurup gönderdiği değerlendirmeler', sayi: a.ozDegerlendirme, yol: '/control/rcsa?durum=YANITLANDI', anlam: 'warning', Ikon: FileCheck },
                    {
                        ad: 'Aksiyon Takibi', sayi: a.geciken + a.yaklasan, yol: '/control/actions?status=GECIKMIS,YAKLASAN', anlam: 'warning', Ikon: AlertTriangle, vurgu: a.geciken ? `${a.geciken} aksiyon gecikti` : undefined,
                        aciklama: a.yaklasan ? `${a.yaklasan} aksiyonun termini 15 gün içinde` : a.geciken ? '' : 'Geciken ya da termini yaklaşan aksiyon yok',
                    },
                    { ad: 'Doğrulama Bekleyen Belgeler', aciklama: 'Birimin aksiyonlar için eklediği belgeler', sayi: a.kanit, yol: '/control/actions?status=KANIT_BEKLENIYOR', anlam: 'warning', Ikon: CheckCircle },
                ]} />
            </DashboardWidget>

            <DashboardWidget
                widgetType="metrics" variant="transparent"
                sag={<div className="w-40"><CustomSelect value={yil} onChange={v => setYil(v as string)} options={[{ value: TUM_YILLAR, label: 'Tüm Yıllar' }, ...panel.yillar.map(y => ({ value: String(y), label: String(y) }))]} /></div>}
            >
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <StatCard title="Onaylanan Kontrol Testi" value={g.test} href="/control/testing?durum=ONAYLANDI" />
                    <StatCard title="Etkin Bulunan Kontrol Testi" value={oran(g.etkin, g.test)} subtext={!g.test ? undefined : `${g.test} testten ${g.etkin}`} tone="success" href="/control/testing?sonuc=ETKIN" />
                    <StatCard title="Onaylanan Öz Değerlendirme" value={oran(g.onaylanan, g.degerlendirme)} subtext={!g.degerlendirme ? undefined : `${g.degerlendirme} değerlendirmeden ${g.onaylanan}`} tone="success" href="/control/rcsa" />
                    <StatCard title="Açık Kritik ve Yüksek Eksiklik" value={g.risk.Kritik + g.risk['Yüksek']} tone="danger" href={eksiklikler({ risk: 'Kritik,Yüksek' })} />
                </div>
            </DashboardWidget>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <RiskDagilimi baslik="Açık Eksikliklerin Risk Dağılımı" sayilar={g.risk} toplamAdi="Açık eksiklik" yol={r => eksiklikler({ risk: r })} />
                <PanelListesi
                    tur="findings" baslik="Açık Eksiklikler" yol="/control/deficiencies" className="lg:col-span-2" kayitlar={panel.sonEksiklikler} bos="Açık eksiklik yok"
                    satir={e => ({ id: e.id, href: `/control/deficiencies/${e.id}`, code: e.code, title: e.title, subtitle: `${e.birim} · ${e.severity}`, status: EKSIKLIK_ADI[e.status] })}
                />
            </div>
            <PanelListesi
                tur="audits" baslik="Son Kontrol Testleri" yol="/control/testing" kayitlar={panel.sonTestler} bos="Kontrol testi yok"
                satir={t => ({ id: t.id, href: `/control/testing?id=${t.id}`, code: t.kod, title: t.baslik, subtitle: formatDate(t.testDate), status: t.result ? SONUC_ADI[t.result] : undefined })}
            />
        </div>
    );
}
