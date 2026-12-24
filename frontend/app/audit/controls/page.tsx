'use client';

import React, { useState } from 'react';
import { Shield, ShieldCheck, Target, Wrench } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { auditApi } from '@/lib/audit-api';

const TURLER = ['Önleyici', 'Tespit Edici', 'Düzeltici'];

export default function ControlsPage() {
    const [secim, setSecim] = useState<{ turSayilari: Record<string, number>; toplam: number; sikliklar: string[] }>({ turSayilari: {}, toplam: 0, sikliklar: [] });
    const liste = useSunucuListesi(
        async ({ suzgec, ara, ...i }): Promise<{ items: any[]; total: number }> => {
            const sonuc = await auditApi.getAllControls({ ...i, search: ara, tur: suzgec.kontrolTuru.join(','), siklik: suzgec.siklik.join(',') });
            setSecim(sonuc);
            return sonuc;
        },
        {
            ara: ['kontrolKodu', 'kontrol', 'surec', 'risk', 'aciklama'], sira: { sutun: 'code', yon: 'asc' }, hata: 'Kontroller okunamadı.',
            suzgec: { kontrolTuru: { secenekler: secenekler(TURLER) }, siklik: { secenekler: secenekler(secim.sikliklar) } },
        },
    );
    const turKarti = (tur: string, simge: React.ReactNode) => <StatCard title={tur} value={secim.turSayilari[tur] ?? 0} icon={simge} {...liste.kart('kontrolTuru', [tur])} />;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Kontrol" value={secim.toplam} icon={<Shield size={20} />} {...liste.kart('kontrolTuru', [])} />
                {turKarti('Önleyici', <ShieldCheck size={20} />)}
                {turKarti('Tespit Edici', <Target size={20} />)}
                {turKarti('Düzeltici', <Wrench size={20} />)}
            </div>

            <PageToolbar
            cubuk={liste.cubuk}
            />

            <DataTable<any>
                data={liste.veri?.items ?? []} rowKey="id"
                columns={[
                    { key: 'code', header: 'Kontrol Kodu', type: 'code', width: '140px', align: 'left', sortable: true },
                    {
                        key: 'name', header: 'Kontrol', grow: true, align: 'left', sortable: true, render: k => (
                            <div>
                                <div className="cell-title">{k.name}</div>
                                {k.description && <div className="cell-subtitle line-clamp-2">{k.description}</div>}
                            </div>
                        ),
                    },
                    { key: 'surec', header: 'Süreç', width: '220px', align: 'left', sortable: false, render: k => <span className="text-sm text-slate-600">{k.risk?.process?.name ?? '-'}</span> },
                    { key: 'type', header: 'Kontrol Türü', width: '140px', align: 'left', sortable: true, render: k => <span className="text-sm text-slate-600">{k.type || '-'}</span> },
                    { key: 'frequency', header: 'Sıklık', width: '130px', align: 'left', sortable: true, render: k => <span className="text-sm text-slate-600">{k.frequency || '-'}</span> },
                ]}
                emptyIcon={Shield} emptyTitle="Kontrol yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="kontrol"
            />
        </div>
    );
}
