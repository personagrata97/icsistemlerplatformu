'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calculator, Users } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { incelemeApi, RISK_SEVIYESI, type RiskSatiri, type RiskSeviyesi } from '@/lib/inceleme-api';
import YeniIncelemePenceresi from './YeniIncelemePenceresi';

export default function MusteriRiskleri() {
    const router = useRouter();
    const { showToast } = useToast();
    const [hesaplaniyor, setHesaplaniyor] = useState(false);
    const [incelenecek, setIncelenecek] = useState<RiskSatiri | null>(null);
    const liste = useSunucuListesi(
        ({ suzgec, tarih: _, ...i }) => incelemeApi.riskler({ ...i, seviye: suzgec.riskSeviyesi.join(',') }),
        { ara: ['musteri', 'musteriNo'], sira: { sutun: 'puan', yon: 'desc' }, hata: 'Müşteri riskleri okunamadı.', suzgec: { riskSeviyesi: { secenekler: secenekler(RISK_SEVIYESI) } } },
    );
    const ozet = liste.veri?.ozet;
    const kart = (s: RiskSeviyesi, sayi?: number) => <StatCard title={`${RISK_SEVIYESI[s]} Riskli`} value={sayi?.toLocaleString('tr-TR') ?? '-'} risk={RISK_SEVIYESI[s]} {...liste.kart('riskSeviyesi', [s])} />;
    const hesapla = async () => {
        setHesaplaniyor(true);
        try {
            const { musteri, degisen, acilan } = await incelemeApi.puanlariYenile();
            showToast(`${musteri.toLocaleString('tr-TR')} müşterinin puanı hesaplandı, ${degisen ? `${degisen.toLocaleString('tr-TR')} puan değişti` : 'değişen yok'}${acilan ? `, ${acilan.toLocaleString('tr-TR')} inceleme açıldı` : ''}.`, 'success');
            await liste.yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Risk puanları hesaplanamadı.'), 'error');
        } finally {
            setHesaplaniyor(false);
        }
    };
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">{kart('YUKSEK', ozet?.yuksek)}{kart('ORTA', ozet?.orta)}{kart('DUSUK', ozet?.dusuk)}</div>
            <PageToolbar cubuk={liste.cubuk} rightActions={<Button variant="secondary" yetki="SANCTION:SCREEN" isLoading={hesaplaniyor} leftIcon={<Calculator size={16} />} onClick={hesapla}>Yeniden Hesapla</Button>} />
            <DataTable<RiskSatiri>
                data={liste.veri?.items ?? []} rowKey="musteriId"
                columns={[
                    { key: 'ad', header: 'Müşteri', width: '240px', align: 'left', render: r => <div className="min-w-[180px]"><div className="text-sm font-semibold text-slate-900">{r.ad}</div><div className="mt-0.5 text-xs text-slate-500">{[r.tur === 'TUZEL' ? 'Tüzel kişi' : 'Gerçek kişi', r.sube].filter(Boolean).join(' · ')}</div></div> },
                    { key: 'puan', header: 'Risk Puanı', width: '110px', align: 'right', sortable: true, render: r => <span className="text-sm font-semibold tabular-nums text-slate-800">{r.puan}</span> },
                    { key: 'seviye', header: 'Risk Seviyesi', width: '130px', render: r => <StatusBadge type="risk" value={RISK_SEVIYESI[r.seviye]} /> },
                    { key: 'nedenler', header: 'Puanın Nedeni', grow: true, align: 'left', render: r => (r.nedenler.length ? <ul className="min-w-[200px] text-sm text-slate-600">{r.nedenler.map(n => <li key={n.ad}>{n.ad}{!!n.puan && <span className="tabular-nums text-slate-500"> +{n.puan}</span>}</li>)}</ul> : '-') },
                    { key: 'inceleme', header: 'Son İnceleme', width: '170px', render: r => (r.inceleme ? <KayitBaglantisi className="whitespace-nowrap" href={`/sanction/reviews/${r.inceleme.id}`} ad={r.inceleme.no} /> : '-') },
                    {
                        key: 'actions', render: r => {
                            const suren = r.inceleme && r.inceleme.durum !== 'SONUCLANDI' ? r.inceleme : null;
                            return <TableActions items={[suren ? { islem: 'incele', onClick: () => router.push(`/sanction/reviews/${suren.id}`) } : { islem: 'incelemeAc', yetki: 'SANCTION:MATCH_DECIDE', onClick: () => setIncelenecek(r) }]} />;
                        },
                    },
                ]}
                emptyIcon={Users} emptyTitle="Puanlanan müşteri yok" emptyDescription="Müşteri verisi yüklenince puanlar hesaplanır." {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="müşteri"
            />
            {incelenecek && <YeniIncelemePenceresi musteri={{ no: incelenecek.musteriId, ad: incelenecek.ad }} onClose={() => setIncelenecek(null)} onAcildi={id => router.push(`/sanction/reviews/${id}`)} />}
        </div>
    );
}
