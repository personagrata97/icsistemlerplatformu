'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardCheck, Gavel, ShieldCheck, Undo2 } from 'lucide-react';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { useBirimEkrani, useBirimKayitlari } from '@/lib/birim-ekrani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { RISK_KABULU_ADI, RISK_KABULU_KAYNAGI, type RiskKabulu, riskKabuluApi, type RiskKabuluDurumu } from '@/lib/risk-kabulu-api';

export default function RiskKabuluListesi({ portal }: { portal: boolean }) {
    return <Suspense fallback={<LoadingState message="Risk kabulleri yükleniyor..." />}><Liste portal={portal} /></Suspense>;
}

const BOS: RiskKabulu[] = [];

function Liste({ portal }: { portal: boolean }) {
    const router = useRouter();
    const [talepler, setTalepler] = useState<RiskKabulu[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try {
            setTalepler(await riskKabuluApi.liste(portal));
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Risk kabulleri okunamadı.'));
        }
    }, [portal]);
    useEffect(() => { yukle(); }, [yukle]);

    const { kok } = useBirimEkrani(), { satirlar: birimin } = useBirimKayitlari(talepler, k => [k.birim, k.onayBirimi]);
    // Risk Yönetimi bütün birimlerin taleplerini görür, birim seçimi yalnızca birim ekranını süzer.
    const tumu = portal ? birimin : talepler ?? BOS;
    const liste = useListe(tumu, {
        ara: { kayitNo: k => k.kayitNo, baslik: k => k.konu, birim: k => k.birim },
        suzgec: {
            durum: { deger: k => [k.durum, ...(k.onayimda ? ['ONAYIMDA'] : [])], secenekler: [...secenekler(RISK_KABULU_ADI), ...(portal ? [{ value: 'ONAYIMDA', label: 'Onayımı Bekleyen' }] : [])] },
            riskSeviyesi: { deger: k => k.seviye, secenekler: secenekler(RISK_DUZEYLERI) }, birim: { deger: k => k.birim },
        },
        yenile: yukle,
    });
    const kart = (...d: (RiskKabuluDurumu | 'ONAYIMDA')[]) => ({ value: talepler ? liste.say('durum', d) : '-', ...liste.kart('durum', d) });
    const ac = (k: RiskKabulu) => router.push(`${portal ? `${kok}/risk-kabulleri` : '/risk/acceptances'}/${k.id}`);
    const kolonlar: Column<RiskKabulu>[] = [
        {
            key: 'konu', header: 'Kayıt', align: 'left', sortable: true, grow: true, render: k => (
                <div className="space-y-1">
                    <div className="font-semibold text-slate-900 line-clamp-2">{k.konu}</div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">{k.kayitNo && <CodeBadge code={k.kayitNo} />}{RISK_KABULU_KAYNAGI[k.kaynak]}</div>
                </div>
            ),
        },
        { key: 'birim', header: 'Birim', width: '140px', align: 'left', sortable: true },
        { key: 'seviye', header: 'Risk Seviyesi', type: 'risk', width: '130px', sortable: true },
        { key: 'created_at', header: 'Talep Tarihi', type: 'date', width: '120px', sortable: true },
        { key: 'bitisTarihi', header: 'Bitiş Tarihi', type: 'date', width: '120px', sortable: true },
        { key: 'durum', header: 'Durum', width: '200px', sortable: true, sortValue: k => RISK_KABULU_ADI[k.durum], render: k => <StatusBadge value={RISK_KABULU_ADI[k.durum]} /> },
        { key: 'actions', render: k => <TableActions items={[{ islem: 'incele', onClick: () => ac(k) }]} /> },
    ];
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {portal ? <StatCard title="Onayımı Bekleyen" icon={Gavel} tone="warning" {...kart('ONAYIMDA')} /> : <StatCard title="Görüş Bekleyen" icon={ClipboardCheck} tone="warning" {...kart('GORUSTE')} />}
                {portal ? <StatCard title="Süren Talep" icon={ClipboardCheck} {...kart('GORUSTE', 'IADEDE', 'ONAYDA')} /> : <StatCard title="Yönetici Onayında" icon={Gavel} tone="warning" {...kart('ONAYDA')} />}
                <StatCard title="Kabul Edilen" icon={ShieldCheck} infoTooltip="Bitiş tarihi gelmemiş kabuller" {...kart('KABUL')} />
                <StatCard title="Reddedilen" icon={Undo2} tone="danger" infoTooltip="Durdurulan talepler dahildir" {...kart('REDDEDILDI', 'DURDURULDU')} />
            </div>
            <PageToolbar cubuk={liste.cubuk} />
            {hata ? <ErrorState message={hata} onRetry={yukle} /> : (
                <DataTable
                    data={liste.satirlar} columns={kolonlar} loading={talepler === null} rowKey="id" onRowClick={ac} paginated itemsPerPage={15}
                    emptyIcon={ShieldCheck} emptyTitle="Risk kabulü yok"
                    emptyDescription={portal ? 'Gideremeyeceğiniz bir risk için talebi, size iletilen kaydın sayfasından açarsınız.' : 'Birimlerin istediği risk kabulleri burada listelenir.'} {...liste.tablo}
                />
            )}
        </div>
    );
}
