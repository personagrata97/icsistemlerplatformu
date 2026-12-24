'use client';

import React, { useEffect, useState } from 'react';
import { GitCompare } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { planApi, planFarklari, type PlanDetayi, type PlanFarki, type PlanKarsilastirmasi } from '@/lib/denetim-plani';

const RENK = { Eklendi: 'success', Çıkarıldı: 'danger', Değişti: 'warning' } as const;

/** Sürümün bir önceki sürüme göre farkları */
export default function PlanFarklari({ plan }: { plan: PlanDetayi }) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<PlanKarsilastirmasi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);

    useEffect(() => {
        setYukleniyor(true);
        planApi.karsilastir(plan.id).then(setVeri).catch(e => showToast(getUserErrorMessage(e, 'Sürümler karşılaştırılamadı.'), 'error')).finally(() => setYukleniyor(false));
    }, [plan.id, plan.updated_at, plan.satirlar, showToast]);

    const farklar = planFarklari(veri);

    return (
        <DataTable<PlanFarki>
            columns={[
                { key: 'tur', header: 'Değişiklik', width: '130px', render: f => <Badge variant={RENK[f.tur]}>{f.tur}</Badge> },
                {
                    key: 'satir', header: 'Denetim', grow: true, align: 'left', sortValue: f => f.satir.title,
                    render: f => (
                        <div className="text-left min-w-0">
                            <div className="cell-title">{f.satir.title}</div>
                            <div className="cell-subtitle">{f.satir.unitName}</div>
                            {f.ayrinti.map(a => <div key={a} className="text-xs text-slate-700 mt-1">{a}</div>)}
                        </div>
                    ),
                },
            ]}
            data={farklar} loading={yukleniyor} rowKey="id" paginated itemsPerPage={10} itemUnit="fark"
            emptyIcon={GitCompare} emptyTitle="Fark yok" emptyDescription={veri ? `Bu sürüm, sürüm ${veri.oncekiSurum} ile aynı denetimleri içeriyor.` : ''}
        />
    );
}
