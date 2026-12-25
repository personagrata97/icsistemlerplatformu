'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield } from 'lucide-react';
import RolPenceresi from '@/components/settings/erisim/RolPenceresi';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { rolApi, type RolSatiri } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';

const durumu = (r: RolSatiri) => (r.aktif ? 'Aktif' : 'Pasif');
const turu = (r: RolSatiri) => (r.hazir ? 'Hazır rol' : 'Kuruma özel');

export default function RollerSayfasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const [roller, setRoller] = useState<RolSatiri[] | null>(null);
    const [yeni, setYeni] = useState<{ kaynakId?: string } | null>(null);
    const yukle = useCallback(async () => {
        try {
            setRoller(await rolApi.liste());
        } catch (e) {
            setRoller(r => r ?? []);
            showToast(getUserErrorMessage(e, 'Roller okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    const liste = useListe(roller ?? [], { ara: { rol: r => r.name, aciklama: r => r.description }, suzgec: { tur: { deger: turu }, durum: { deger: durumu } }, yenile: yukle });
    const ac = (r: RolSatiri) => router.push(`/settings/roles/${r.id}`);
    return (
        <div>
            <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Rol" onAddClick={() => setYeni({})} />
            <DataTable<RolSatiri>
                data={liste.satirlar} rowKey="id" loading={!roller} onRowClick={ac} emptyIcon={Shield} emptyTitle="Rol yok" itemUnit="rol" {...liste.tablo}
                columns={[
                    { key: 'name', header: 'Rol', grow: true, align: 'left', sortable: true, baslik: true, render: r => <div className="min-w-[220px]"><p className="cell-title">{r.name}</p>{r.description && <p className="cell-subtitle">{r.description}</p>}</div> },
                    { key: 'hazir', header: 'Tür', width: '130px', sortable: false, infoTooltip: 'Hazır rolün adı değişmez, yetkileri değişebilir', render: r => <span className="text-sm text-slate-700">{turu(r)}</span> },
                    { key: 'yetkiSayisi', header: 'Yetki', width: '100px', align: 'right', sortable: true },
                    { key: 'kisiSayisi', header: 'Kişi', width: '100px', align: 'right', sortable: true, infoTooltip: 'Bu rolü taşıyan aktif kullanıcılar' },
                    { key: 'aktif', header: 'Durum', width: '110px', sortable: false, render: r => <StatusBadge value={durumu(r)} /> },
                    { key: 'actions', render: r => <TableActions items={[{ islem: 'incele', onClick: () => ac(r) }, { islem: 'kopyala', onClick: () => setYeni({ kaynakId: r.id }) }]} /> },
                ]}
            />
            {yeni && <RolPenceresi roller={(roller ?? []).filter(r => r.aktif)} kaynakId={yeni.kaynakId} onClose={() => setYeni(null)} onKaydedildi={id => router.push(`/settings/roles/${id}`)} />}
        </div>
    );
}
