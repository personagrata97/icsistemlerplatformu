'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, Gavel, ScanSearch, Search, ShieldAlert, Users } from 'lucide-react';
import { useToast } from '@/components/Toast';
import EslesmeListesi from '@/components/sanction/EslesmeListesi';
import ActionLink from '@/components/ui/ActionLink';
import Alert from '@/components/ui/Alert';
import StatCard from '@/components/ui/StatCard';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { vakaApi, type VakaListesi } from '@/lib/vaka-api';
import type { YaptirimListesi } from '@/lib/yaptirim';

type Sayilar = Awaited<ReturnType<typeof sanctionApi.getDashboardStats>>;
const BEKLEYENLER = ['ACIK', 'INCELEMEDE'];

export default function MasakUyumAnaPaneli() {
    const { showToast } = useToast();
    const [sayilar, setSayilar] = useState<Sayilar | null>(null);
    const [sorunlu, setSorunlu] = useState<YaptirimListesi[]>([]);
    const [vakalar, setVakalar] = useState<VakaListesi['ozet'] | null>(null);
    const vakaGorur = useAuth().yetkili('SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE');
    const [durum, setDurum] = useState(BEKLEYENLER);

    const oku = useCallback(async () => {
        try {
            const [s, l, v] = await Promise.all([sanctionApi.getDashboardStats(), sanctionApi.getLists(), vakaGorur ? vakaApi.liste({ pageSize: 1 }) : null]);
            setVakalar(v?.ozet ?? null);
            setSayilar(s);
            setSorunlu(l.filter(x => x.durum !== 'GUNCEL'));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Ana panel okunamadı.'), 'error');
        }
    }, [showToast, vakaGorur]);
    useEffect(() => { oku(); }, [oku]);

    const kart = (kod: string) => ({ active: durum.length === 1 && durum[0] === kod, onClick: () => setDurum(d => (d.length === 1 && d[0] === kod ? BEKLEYENLER : [kod])) });
    const adet = (n?: number) => (n ?? 0).toLocaleString('tr-TR');
    const eksik = sorunlu.some(l => l.durum === 'YUKLENMEDI');

    return (
        <div className="space-y-6">
            {sorunlu.length > 0 && (
                <Alert
                    variant={eksik ? 'error' : 'warning'} title={eksik ? 'Yüklenmemiş yaptırım listesi var' : 'Yenilenmesi gereken yaptırım listesi var'} description={`${sorunlu.map(l => l.ad).join(', ')}.`}
                    action={<ActionLink href="/sanction/lists">Listelere Git</ActionLink>}
                />
            )}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Taranan Müşteri" value={adet(sayilar?.musteri)} icon={Users} href="/sanction/history" />
                <StatCard title="Yüksek Benzerlik" value={adet(sayilar?.yuksek)} tone="danger" icon={AlertTriangle} {...kart('ACIK')} />
                <StatCard title="İnceleme Bekleyen" value={adet(sayilar?.bekleyen)} tone="warning" icon={Search} {...kart('INCELEMEDE')} />
                <StatCard title="Doğrulanan Eşleşme" value={adet(sayilar?.dogrulanan)} tone="danger" icon={ShieldAlert} {...kart('DOGRULANDI')} />
            </div>
            {vakalar && (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <StatCard title="İncelenen Şüpheli İşlem" value={adet(vakalar.incelemede)} icon={ScanSearch} href="/sanction/cases?durum=INCELEMEDE" />
                    <StatCard title="Karar Bekleyen Vaka" value={adet(vakalar.kararda)} tone="warning" icon={Gavel} href="/sanction/cases?durum=KARARDA" />
                    <StatCard title="Son 2 İş Günü" value={adet(vakalar.yaklasan)} tone="warning" icon={Clock} infoTooltip="Bildirim süresinin dolmasına en çok 2 iş günü kalan vakalar" href="/sanction/cases?sure=YAKLASIYOR" />
                    <StatCard title="Bildirim Süresi Geçen" value={adet(vakalar.geciken)} tone="danger" icon={AlertTriangle} href="/sanction/cases?sure=GECIKTI" />
                </div>
            )}
            <EslesmeListesi durum={durum} onDegisti={oku} />
        </div>
    );
}
