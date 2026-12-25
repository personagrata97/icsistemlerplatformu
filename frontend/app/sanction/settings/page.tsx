'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import KuralPenceresi, { kuralDegeri } from '@/components/sanction/KuralPenceresi';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { vakaApi, type SenaryoSonucu } from '@/lib/vaka-api';
import type { TaramaAyari } from '@/lib/yaptirim';

const GRUPLAR = { lists: { kod: 'YAPTIRIM', ad: 'Yaptırım Taraması' }, scenarios: { kod: 'SENARYO', ad: 'Şüpheli İşlem Taraması' }, risk: { kod: 'RISK', ad: 'Müşteri Riski' }, report: { kod: 'BILDIRIM', ad: 'MASAK Bildirimi' } } as const;
type Sekme = keyof typeof GRUPLAR;
/** Senaryonun açma kapama satırının altında içerlek duran eşiği */
const esik = (k: TaramaAyari) => k.grup === 'SENARYO' && k.birim !== 'EVET_HAYIR';

export default function UyumKurallari() {
    const { showToast } = useToast();
    const vakaGorur = useAuth().yetkili('SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE');
    const [kurallar, setKurallar] = useState<TaramaAyari[] | null>(null);
    const [senaryolar, setSenaryolar] = useState<SenaryoSonucu[] | null>(null);
    const [secili, setSecili] = useState<TaramaAyari | null>(null);
    const [sekme, setSekme] = useUrlTab(Object.keys(GRUPLAR) as Sekme[], 'lists');

    const oku = useCallback(async () => {
        try {
            const [k, s] = await Promise.all([sanctionApi.getParameters(), vakaGorur ? vakaApi.senaryolar() : null]);
            setKurallar(k);
            setSenaryolar(s);
        } catch (e) {
            setKurallar(k => k ?? []);
            showToast(getUserErrorMessage(e, 'Uyum kuralları okunamadı.'), 'error');
        }
    }, [showToast, vakaGorur]);
    useEffect(() => { oku(); }, [oku]);
    const gorunen = (kurallar ?? []).filter(k => k.grup === GRUPLAR[sekme].kod), bolumler = gorunen.length ? [...new Set(gorunen.map(k => k.bolum))] : [undefined];
    const bekleyen = (kod: string) => kurallar?.filter(k => k.grup === kod && k.oneri).length || undefined;

    return (
        <div className="space-y-6">
            <SegmentedTabs activeTab={sekme} onChange={s => setSekme(s as Sekme)} tabs={Object.entries(GRUPLAR).map(([id, g]) => ({ id, label: g.ad, count: bekleyen(g.kod) }))} />
            {bolumler.map(b => (
                <DataTable<TaramaAyari>
                    key={b ?? sekme} title={b}
                    data={gorunen.filter(k => k.bolum === b)} rowKey="kod" loading={!kurallar} emptyIcon={SlidersHorizontal} onRowClick={setSecili}
                    columns={[
                        { key: 'ad', header: 'Kural', sortable: false, grow: true, align: 'left', render: k => <div className={`min-w-[220px] text-sm ${esik(k) ? 'sm:pl-6' : ''}`}><span className={`mr-2 ${esik(k) ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>{k.ad}</span>{k.oneri && <StatusBadge size="sm" value="Onay Bekliyor" />}{k.aciklama && <span className="block text-slate-600">{k.aciklama}</span>}</div> },
                        { key: 'deger', header: 'Değer', sortable: false, width: '200px', align: 'right', render: k => <div className="ml-auto max-w-[200px] whitespace-normal text-sm font-semibold tabular-nums text-slate-800">{kuralDegeri(k)}{k.oneri && <span className="block text-xs font-normal text-amber-700">Önerilen: {kuralDegeri(k, k.oneri.deger)}</span>}</div> },
                        { key: 'updated_at', header: 'Son Değişiklik', sortable: false, width: '200px', align: 'left', render: k => (k.guncelleyen ? <div className="whitespace-nowrap text-sm text-slate-700">{k.guncelleyen}<span className="block text-xs text-slate-500">{formatDateTime(k.updated_at)}</span></div> : '-') },
                        { key: 'actions', render: k => <TableActions items={[k.oneri && !k.oneri.benim ? { islem: 'degerlendir', onClick: () => setSecili(k) } : { islem: 'duzenle', onClick: () => setSecili(k) }]} /> },
                    ]}
                />
            ))}
            {sekme === 'scenarios' && senaryolar && (
                <section className="space-y-3">
                    <p className="text-sm font-bold text-slate-800">Senaryoların Sonuçları</p>
                    <DataTable<SenaryoSonucu>
                        data={senaryolar} rowKey="kod"
                        columns={[
                            { key: 'ad', header: 'Senaryo', grow: true, align: 'left', render: s => <span className="text-sm font-semibold text-slate-900">{s.ad}</span> },
                            { key: 'vaka', header: 'Açılan Vaka', width: '130px', align: 'right' }, { key: 'suren', header: 'Süren', width: '130px', align: 'right' },
                            { key: 'bildirilen', header: 'Bildirilen', width: '130px', align: 'right' }, { key: 'bildirilmeyen', header: 'Bildirilmeyen', width: '140px', align: 'right' },
                        ]}
                    />
                </section>
            )}
            {secili && <KuralPenceresi key={secili.kod} kural={secili} onClose={() => setSecili(null)} onDegisti={() => { setSecili(null); oku(); }} />}
        </div>
    );
}
