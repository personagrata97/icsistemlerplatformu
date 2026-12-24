'use client';

import React, { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import DashboardWidget from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';
import StatCard from '@/components/ui/StatCard';
import { ekipApi } from '@/lib/ekip-api';

const puanYaz = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
type AlanOrtalamasi = { ad: string; puan: number; kisi: number };

/** Denetim ekibinin yetkinlik ortalamaları; puanlar Yetkinlik Matrisi'ndeki değerlendirmelerden gelir. */
export default function YetkinlikOzeti() {
    const [alanlar, setAlanlar] = useState<AlanOrtalamasi[] | null>(null);
    useEffect(() => {
        ekipApi.yetkinlikler('audit').then(({ alanlar: tanimlar, ekip }) => setAlanlar(tanimlar.flatMap(y => {
            const puanlar = ekip.map(p => p.puanlar[y.alan]).filter(p => p !== undefined);
            return puanlar.length ? [{ ad: y.ad, puan: puanlar.reduce((t, n) => t + n, 0) / puanlar.length, kisi: puanlar.length }] : [];
        }).sort((a, b) => a.puan - b.puan))).catch(() => setAlanlar([]));
    }, []);
    if (!alanlar) return null;
    const farkli = alanlar.length > 1 && alanlar[0].puan < alanlar[alanlar.length - 1].puan;

    return (
        <DashboardWidget widgetType="skills" title="Ekibin Yetkinlik Düzeyi" icon={Target} color="indigo" infoTooltip="Yetkinlik Matrisi'ndeki puanların 4 üzerinden ortalaması" actionHref="/audit/staff/skills" actionLabel="Yetkinlik Matrisi">
            {!alanlar.length ? <EmptyState variant="minimal" icon={Target} title="Değerlendirme yok" description="Ekip değerlendirildiğinde ortalamalar burada görünür." /> : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {alanlar.map((a, i) => (
                        <StatCard key={a.ad} title={a.ad} value={`${puanYaz(a.puan)} / 4`} subtext={farkli && i === 0 ? 'Geliştirilecek alan' : farkli && i === alanlar.length - 1 ? 'En güçlü alan' : `${a.kisi} kişi değerlendirildi`} color={farkli && i === 0 ? 'amber' : farkli && i === alanlar.length - 1 ? 'emerald' : 'indigo'} />
                    ))}
                </div>
            )}
        </DashboardWidget>
    );
}
