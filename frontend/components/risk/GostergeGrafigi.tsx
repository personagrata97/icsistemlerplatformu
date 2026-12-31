'use client';

import React from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import GrafikIpucu from '@/components/shared/GrafikIpucu';
import { useGrafik } from '@/lib/grafik';
import { formatDate } from '@/lib/format-utils';
import { LIMIT_ADI, type GostergeDetayi } from '@/lib/risk-gosterge';
import { gostergeDegeri } from '@/lib/risk-uyari';

const kisa = (n: number, birim: string) => {
    const metin = n.toLocaleString('tr-TR', { notation: Math.abs(n) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 });
    return birim === 'YUZDE' ? `%${metin}` : birim === 'TUTAR' ? `${metin} TL` : metin;
};

/** Göstergenin son bir yıldaki seyri ve limitleri */
export default function GostergeGrafigi({ gosterge }: { gosterge: Pick<GostergeDetayi, 'ad' | 'birim' | 'gecmis' | 'limitler'> }) {
    const grafik = useGrafik();
    const { birim, gecmis, limitler } = gosterge;
    const { izgara, eksen, seri: cizgi, yuzey, eksenYazisi } = grafik;
    const degerler = [...gecmis.map(g => g.deger), ...limitler.map(l => l.esik_deger)];
    const tavan = Math.max(...degerler, 1) * 1.1;

    return (
        <div className="h-56 w-full" role="img" aria-label={`${gosterge.ad}, ${formatDate(gecmis[0].tarih)} ile ${formatDate(gecmis[gecmis.length - 1].tarih)} arasındaki değerler`}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={gecmis.map(g => ({ ...g, t: new Date(g.tarih).getTime() }))} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={izgara} />
                    <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={t => formatDate(new Date(t).toISOString())} tick={eksenYazisi} tickLine={false} axisLine={{ stroke: izgara }} minTickGap={48} />
                    <YAxis domain={[Math.min(0, ...degerler), tavan]} tickFormatter={n => kisa(n, birim)} tick={eksenYazisi} tickLine={false} axisLine={false} width={64} />
                    <Tooltip
                        cursor={{ stroke: eksen, strokeWidth: 1 }}
                        content={({ active, payload }) => (active && payload?.length ? (
                            <GrafikIpucu baslik={formatDate(payload[0].payload.tarih)} satirlar={[{ deger: gostergeDegeri(payload[0].payload.deger, birim) }]} />
                        ) : null)}
                    />
                    {limitler.map(l => (
                        <ReferenceLine key={l.id} y={l.esik_deger} stroke={l.seviye === 'RED' ? grafik.danger : grafik.warning} strokeDasharray="4 4" label={{ value: `${LIMIT_ADI[l.seviye]} ${kisa(l.esik_deger, birim)}`, position: 'insideBottomRight', fontSize: 10, fill: eksen }} />
                    ))}
                    <Line type="linear" dataKey="deger" stroke={cizgi} strokeWidth={2} isAnimationActive={false} dot={gecmis.length <= 31 ? { r: 4, fill: cizgi, stroke: yuzey, strokeWidth: 2 } : false} activeDot={{ r: 5, stroke: yuzey, strokeWidth: 2 }} />
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}
