'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, FileText, Gavel, ListChecks } from 'lucide-react';
import EksiklikFormPenceresi from '@/components/kontrol/EksiklikFormPenceresi';
import { useToast } from '@/components/Toast';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable from '@/components/ui/DataTable';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useDisaAktar from '@/hooks/useDisaAktar';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { gunu, RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { AKSIYON_BITTI } from '@/lib/aksiyon';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { EKSIKLIK_ADI, EKSIKLIK_GECIKMESI, type Eksiklik, type EksiklikBilgisi } from '@/lib/kontrol';

/** Eksikliğin beklenen sonraki tarihi: birimin yanıt süresi ya da en yakın aksiyon termini */
function siradakiTarih(e: Eksiklik): { ad: string; tarih: string } | null {
    if (e.status === 'BIRIMDE' && e.replyDeadline) return { ad: 'Yanıt', tarih: e.replyDeadline };
    const [ilk] = e.status === 'AKSIYONDA' ? e.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum)).map(a => a.terminTarihi).sort() : [];
    return ilk ? { ad: 'Aksiyon', tarih: ilk } : null;
}

export default function EksikliklerSayfasi() {
    return <Suspense fallback={<LoadingState message="Eksiklikler yükleniyor..." />}><Eksiklikler /></Suspense>;
}

function Eksiklikler() {
    const router = useRouter();
    const adres = useSearchParams();
    const { showToast } = useToast();
    const [yeni, setYeni] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);
    const [birimler, setBirimler] = useState<string[]>([]);
    const acilis = (ad: string) => adres.get(ad)?.split(',');
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const veri = await kontrolApi.eksiklikler({ ...i, durum: suzgec.durum.join(','), risk: suzgec.riskSeviyesi.join(','), birim: suzgec.birim.join(','), gecikme: suzgec.gecikme.join(',') });
            setBirimler(veri.birimler);
            return veri;
        },
        {
            ara: ['eksiklikNo', 'eksiklik', 'birim', 'kontrol'], sira: { sutun: 'created_at', yon: 'desc' }, hata: 'Kontrol eksiklikleri okunamadı.',
            suzgec: {
                durum: { secenekler: secenekler(EKSIKLIK_ADI), acilis: acilis('durum') }, riskSeviyesi: { secenekler: secenekler(RISK_DUZEYLERI), acilis: acilis('risk') },
                birim: { secenekler: secenekler(birimler) }, gecikme: { secenekler: secenekler(EKSIKLIK_GECIKMESI), acilis: acilis('gecikme') },
            },
        },
    );
    const { veri } = liste;
    const ozet = veri?.ozet;
    const ac = (e: Eksiklik) => router.push(`/control/deficiencies/${e.id}`);
    const kaydet = async (e: EksiklikBilgisi, controlId: string) => {
        setBekliyor(true);
        try {
            const { id, code } = await kontrolApi.eksiklikAc({ controlId }, e);
            showToast(`${code} numaralı eksiklik açıldı.`, 'success');
            router.push(`/control/deficiencies/${id}`);
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Eksiklik açılamadı.'), 'error');
            setBekliyor(false);
        }
    };
    const disaAktar = useDisaAktar('Kontrol Eksiklikleri', liste.tumunuOku, e => {
        const s = siradakiTarih(e);
        return {
            'Eksiklik No': e.code, Eksiklik: e.title, Tespit: e.description, 'Kök Neden': e.rootCause, Öneri: e.recommendation, 'Kontrol Kodu': e.control.code, Kontrol: e.control.title, 'Risk Seviyesi': e.severity, Birim: e.responsibleUnit,
            'Birime Gönderildi': formatDate(e.sentToUnitAt), 'Beklenen Tarih': s ? `${formatDate(s.tarih)} (${s.ad})` : '-', Durum: EKSIKLIK_ADI[e.status],
        };
    });
    const bugun = gunu(new Date());

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard title="Taslak" value={ozet?.taslak ?? '-'} icon={FileText} tone="neutral" infoTooltip="Açılmış, henüz birime gönderilmemiş eksiklikler" {...liste.kart('durum', ['TASLAK'])} />
                <StatCard title="Birimde" value={ozet?.birimde ?? '-'} icon={Clock} tone="warning" infoTooltip="Birimin yanıtı bekleniyor" {...liste.kart('durum', ['BIRIMDE'])} />
                <StatCard title="Karar Bekleyen" value={ozet?.kararBekleyen ?? '-'} icon={Gavel} tone="warning" infoTooltip="Birimin yanıtladığı ya da üst yönetime sunulan eksiklikler" {...liste.kart('durum', ['YANITLANDI', 'UST_YONETIMDE'])} />
                <StatCard title="Aksiyonu Süren" value={ozet?.aksiyonda ?? '-'} icon={ListChecks} {...liste.kart('durum', ['AKSIYONDA'])} />
                <StatCard title="Geciken" value={ozet?.geciken ?? '-'} icon={AlertTriangle} tone="danger" infoTooltip="Yanıt süresi ya da aksiyon termini geçen eksiklikler" {...liste.kart('gecikme', ['YANIT', 'AKSIYON'])} />
            </div>

            <PageToolbar cubuk={liste.cubuk} showExportButton onExportClick={disaAktar} showAddButton addButtonText="Yeni Eksiklik" addYetki="CONTROL:CREATE" onAddClick={() => setYeni(true)} />

            <DataTable<Eksiklik>
                data={veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'code', header: 'Eksiklik No', width: '150px', sortable: true, render: e => <CodeBadge code={e.code} /> },
                    {
                        key: 'title', header: 'Eksiklik', grow: true, align: 'left', render: e => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{e.title}</div>
                                <div className="text-xs font-normal text-slate-500 mt-0.5 line-clamp-1">{e.control.code} {e.control.title}</div>
                            </div>
                        ),
                    },
                    { key: 'severity', header: 'Risk Seviyesi', width: '130px', sortable: true, type: 'risk' },
                    { key: 'responsibleUnit', header: 'Birim', width: '180px', align: 'left', sortable: true, render: e => <span className="text-sm text-slate-700">{e.responsibleUnit}</span> },
                    {
                        key: 'termin', header: 'Beklenen Tarih', width: '150px', render: e => {
                            const s = siradakiTarih(e);
                            if (!s) return '-';
                            const gecti = gunu(s.tarih) < bugun;
                            return <span className={gecti ? 'text-sm font-semibold text-red-700' : 'text-sm text-slate-600'}>{formatDate(s.tarih)}<span className="block text-xs">{s.ad}{gecti && ' gecikti'}</span></span>;
                        },
                    },
                    { key: 'status', header: 'Durum', width: '200px', sortable: true, render: e => <StatusBadge value={EKSIKLIK_ADI[e.status]} /> },
                    { key: 'actions', render: e => <TableActions items={[{ islem: 'incele', onClick: () => ac(e) }]} /> },
                ]}
                emptyIcon={CheckCircle2} emptyTitle="Eksiklik yok" emptyDescription="Etkin bulunmayan testlerden ve değerlendirmelerden açılan eksiklikler burada listelenir."
                {...liste.tablo} totalItems={veri?.total ?? 0} itemUnit="eksiklik"
            />

            {yeni && <EksiklikFormPenceresi bekliyor={bekliyor} onClose={() => setYeni(false)} onKaydet={kaydet} />}
        </div>
    );
}
