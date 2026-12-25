'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, UserCheck, UserMinus, UserX, Users } from 'lucide-react';
import KullaniciPenceresi from '@/components/settings/erisim/KullaniciPenceresi';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { secenekler } from '@/lib/alanlar';
import { HESAP_DURUMU, kullaniciApi, type KullaniciSatiri } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDateTime, getPhotoUrl } from '@/lib/format-utils';

const durumu = (u: KullaniciSatiri) => (!u.isActive ? 'Pasif' : u.kilitli ? 'Kilitli' : 'Aktif');
const rolleri = (u: KullaniciSatiri) => u.roller.map(r => r.name).join(', ');
const hesapTuru = (u: KullaniciSatiri) => (u.isAdUser ? 'Şirket hesabı' : 'Yerel hesap');

export default function KullanicilarSayfasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const [yeni, setYeni] = useState(false);
    const [listeler, setListeler] = useState<{ roller: { id: string; name: string }[]; birimler: string[] }>({ roller: [], birimler: [] });
    const liste = useSunucuListesi(
        async ({ suzgec, tarih: _, ...i }) => {
            const s = await kullaniciApi.liste({ ...i, durum: suzgec.hesapDurumu.join(','), rol: suzgec.rol.join(','), birim: suzgec.birim.join(',') });
            setListeler({ roller: s.roller, birimler: s.birimler });
            return s;
        },
        {
            ara: ['adSoyad', 'kullaniciAdi', 'sicilNo'], sira: { sutun: 'displayName', yon: 'asc' }, hata: 'Kullanıcılar okunamadı.',
            suzgec: {
                hesapDurumu: { secenekler: secenekler(HESAP_DURUMU) }, birim: { secenekler: secenekler(listeler.birimler) },
                rol: { secenekler: [...listeler.roller.map(r => ({ value: r.id, label: r.name })), { value: 'YOK', label: 'Rolü olmayanlar' }] },
            },
        },
    );
    const ozet = liste.veri?.ozet;
    const ac = (u: KullaniciSatiri) => router.push(`/settings/users/${u.id}`);
    const indir = async () => {
        try {
            const { items } = await liste.tumunuOku();
            exportRecordsToExcel(items.map(u => ({
                'Ad Soyad': u.displayName, 'Kullanıcı Adı': u.username, 'Sicil No': u.registerNumber ?? '-', Ünvan: u.title ?? '-', Birim: u.department ?? '-', Roller: rolleri(u) || '-', 'Hesap Türü': hesapTuru(u),
                Durum: durumu(u), 'Son Giriş': u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '-', 'Hesabın Açılışı': formatDateTime(u.createdAt),
            })), 'Kullanıcılar');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <StatCard title="Aktif" value={ozet?.ETKIN ?? '-'} icon={UserCheck} tone="success" {...liste.kart('hesapDurumu', ['ETKIN'])} />
                <StatCard title="Pasif" value={ozet?.PASIF ?? '-'} icon={UserMinus} tone="neutral" {...liste.kart('hesapDurumu', ['PASIF'])} />
                <StatCard title="Kilitli" value={ozet?.KILITLI ?? '-'} icon={Lock} tone="danger" infoTooltip="Üst üste hatalı şifre girildiği için geçici olarak kapanan hesaplar" {...liste.kart('hesapDurumu', ['KILITLI'])} />
                <StatCard title="Hiç Girmeyen" value={ozet?.GIRMEDI ?? '-'} icon={UserX} tone="warning" {...liste.kart('hesapDurumu', ['GIRMEDI'])} />
                <StatCard title="90 Gündür Girmeyen" value={ozet?.KULLANILMIYOR ?? '-'} icon={UserX} tone="warning" {...liste.kart('hesapDurumu', ['KULLANILMIYOR'])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Kullanıcı" onAddClick={() => setYeni(true)} showExportButton onExportClick={indir} />
            <DataTable<KullaniciSatiri>
                data={liste.veri?.items ?? []} rowKey="id" onRowClick={ac}
                columns={[
                    { key: 'displayName', header: 'Kullanıcı', grow: true, align: 'left', sortable: true, baslik: true, render: u => <PersonCell name={u.displayName} title={u.title ?? undefined} avatarUrl={getPhotoUrl(u.photoUrl ?? undefined)} /> },
                    { key: 'username', header: 'Kullanıcı Adı', width: '170px', align: 'left', sortable: true, render: u => <div className="text-sm text-slate-700">{u.username}<div className="text-xs text-slate-500">{hesapTuru(u)}</div></div> },
                    { key: 'department', header: 'Birim', width: '200px', align: 'left', sortable: true, render: u => <span className="text-sm text-slate-700">{u.department || '-'}</span> },
                    { key: 'roller', header: 'Roller', width: '220px', align: 'left', sortable: false, render: u => <span className="text-sm text-slate-700">{rolleri(u) || <span className="text-slate-400">Rol verilmemiş</span>}</span> },
                    { key: 'lastLoginAt', header: 'Son Giriş', width: '150px', sortable: true, render: u => <span className="whitespace-nowrap text-sm tabular-nums text-slate-700">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '-'}</span> },
                    { key: 'isActive', header: 'Durum', width: '110px', sortable: false, render: u => <StatusBadge value={durumu(u)} /> },
                    { key: 'actions', render: u => <TableActions items={[{ islem: 'incele', onClick: () => ac(u) }]} /> },
                ]}
                emptyIcon={Users} emptyTitle="Kullanıcı yok" {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="kullanıcı"
            />
            {yeni && <KullaniciPenceresi onClose={() => setYeni(false)} onKaydedildi={id => router.push(`/settings/users/${id}`)} />}
        </div>
    );
}
