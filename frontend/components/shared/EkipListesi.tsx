'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, UserMinus, UserCheck, Users } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import IsDevriPenceresi from '@/components/shared/IsDevriPenceresi';
import PersonelPenceresi from '@/components/shared/PersonelPenceresi';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useListe from '@/hooks/useListe';
import { devirApi } from '@/lib/devir-api';
import { EKIP_YONETICISI, ekipApi, type EkipModulu, type EkipUyesi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatPhone, getPhotoUrl } from '@/lib/format-utils';

const durumu = (u: EkipUyesi) => (u.isActive ? 'Aktif' : 'Pasif');

/** Modülün ekibi; dört iç sistem modülü aynı listeyi kullanır. */
export default function EkipListesi({ modul }: { modul: EkipModulu }) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const router = useRouter();
    const yonetim = EKIP_YONETICISI[modul];
    const [ekip, setEkip] = useState<EkipUyesi[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [duzenlenen, setDuzenlenen] = useState<EkipUyesi | 'yeni' | null>(null);
    const [durumuDegisen, setDurumuDegisen] = useState<EkipUyesi | null>(null);
    const [gerekce, setGerekce] = useState('');
    // Bildirimden gelen bağlantı, işi devredilecek kişiyi adreste taşır. Kişi ekipte değil, birimde de olabilir.
    const adres = useSearchParams(), [devredilen, setDevredilen] = useState(adres.get('devir'));
    const [mesgul, setMesgul] = useState(false);

    const oku = useCallback(async () => {
        try { setEkip(await ekipApi.liste(modul)); } catch (e) { showToast(getUserErrorMessage(e, 'Ekip okunamadı.'), 'error'); } finally { setYukleniyor(false); }
    }, [modul, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const ac = (u: EkipUyesi) => router.push(u.id === user?.id ? `/${modul}/profile` : `/${modul}/staff/${u.id}`);
    const devirKapat = () => { setDevredilen(null); if (adres.get('devir')) router.replace(`/${modul}/staff`); };
    const durumDegistir = async () => {
        if (!durumuDegisen) return;
        setMesgul(true);
        try {
            await ekipApi.durum(modul, durumuDegisen.id, !durumuDegisen.isActive, gerekce.trim() || undefined);
            showToast(durumuDegisen.isActive ? 'Personel pasife alındı.' : 'Personel yeniden etkinleştirildi.', 'success');
            setDurumuDegisen(null);
            await oku();
            // Ayrılan kişinin işi varsa devir penceresi kendiliğinden açılır.
            if (durumuDegisen.isActive && (await devirApi.oku(modul, durumuDegisen.id)).gruplar.length) setDevredilen(durumuDegisen.id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Personelin durumu değiştirilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    const liste = useListe(ekip, {
        ara: { adSoyad: u => u.displayName, unvan: u => u.title, sicilNo: u => u.registerNumber, ePosta: u => u.email },
        suzgec: { durum: { deger: durumu }, unvan: { deger: u => u.title }, sertifika: { deger: u => u.sertifikalar } },
        yenile: oku,
    });
    const sertifikalar = [...new Set(ekip.flatMap(u => u.sertifikalar))];
    const say = (aktif: boolean) => ekip.filter(u => u.isActive === aktif).length;

    return (
        <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Toplam Personel" value={ekip.length} icon={Users} {...liste.kart('durum', [])} />
                <StatCard title="Aktif Personel" value={say(true)} icon={UserCheck} tone="success" {...liste.kart('durum', ['Aktif'])} />
                <StatCard title="Pasif Personel" value={say(false)} icon={UserMinus} tone="neutral" {...liste.kart('durum', ['Pasif'])} />
                <StatCard title="Sertifikalı Personel" value={liste.say('sertifika', sertifikalar)} icon={Award} infoTooltip="En az bir mesleki sertifikası olan personel" {...liste.kart('sertifika', sertifikalar)} />
            </div>

            <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Personel" addYetki={yonetim} onAddClick={() => setDuzenlenen('yeni')} />

            <DataTable<EkipUyesi> data={liste.satirlar} rowKey="id" loading={yukleniyor} paginated itemsPerPage={20} itemUnit="kişi" onRowClick={ac}
                columns={[
                    { key: 'displayName', header: 'Personel', grow: true, align: 'left', sortable: true, render: u => <PersonCell name={u.displayName} title={u.title ?? undefined} avatarUrl={getPhotoUrl(u.photoUrl ?? undefined)} /> },
                    { key: 'registerNumber', header: 'Sicil No', width: '120px', align: 'left', sortable: true, render: u => <span className="text-sm tabular-nums text-slate-700">{u.registerNumber || '-'}</span> },
                    { key: 'email', header: 'İletişim', width: '260px', align: 'left', render: u => <div className="text-sm text-slate-700">{u.email || '-'}{u.phoneNumber && <div className="text-xs text-slate-500">{formatPhone(u.phoneNumber)}</div>}</div> },
                    { key: 'roller', header: 'Rol', width: '180px', align: 'left', render: u => <span className="text-sm text-slate-700">{u.roller.join(', ')}</span> },
                    { key: 'sertifikalar', header: 'Sertifikalar', width: '200px', align: 'left', render: u => (u.sertifikalar.length ? <div className="flex flex-wrap gap-1">{u.sertifikalar.map(s => <Badge key={s} size="sm" variant="info">{s}</Badge>)}</div> : <span className="text-slate-400">-</span>) },
                    { key: 'isActive', header: 'Durum', width: '110px', align: 'center', render: u => <StatusBadge value={durumu(u)} /> },
                    {
                        key: 'actions', render: u => (
                            <TableActions items={[
                                { islem: 'incele', onClick: () => ac(u) },
                                { islem: 'duzenle', yetki: yonetim, hidden: !u.duzenlenebilir, onClick: () => setDuzenlenen(u) },
                                { islem: 'isleriDevret', yetki: yonetim, onClick: () => setDevredilen(u.id) },
                                { islem: u.isActive ? 'pasifeAl' : 'etkinlestir', yetki: yonetim, hidden: !u.duzenlenebilir || u.id === user?.id, onClick: () => { setGerekce(''); setDurumuDegisen(u); } },
                            ]} />
                        ),
                    },
                ]}
                emptyIcon={Users} emptyTitle="Personel yok" {...liste.tablo}
            />

            {duzenlenen && <PersonelPenceresi modul={modul} uye={duzenlenen === 'yeni' ? null : duzenlenen} onKapat={() => setDuzenlenen(null)} onKaydedildi={oku} />}
            {devredilen && yetkili(yonetim) && <IsDevriPenceresi modul={modul} kisiId={devredilen} onKapat={devirKapat} />}
            <ConfirmModal
                isOpen={!!durumuDegisen} onClose={() => setDurumuDegisen(null)} onConfirm={durumDegistir} isLoading={mesgul} requireReason={durumuDegisen?.isActive} reason={gerekce} onReasonChange={setGerekce}
                title={durumuDegisen?.isActive ? 'Personeli Pasife Al' : 'Personeli Etkinleştir'} confirmText={durumuDegisen?.isActive ? 'Pasife Al' : 'Etkinleştir'} variant={durumuDegisen?.isActive ? 'danger' : 'info'}
                message={durumuDegisen?.isActive ? `${durumuDegisen.displayName} sisteme giriş yapamaz, açık oturumu kapanır. Geçmiş kayıtları korunur.` : `${durumuDegisen?.displayName ?? ''} yeniden sisteme giriş yapabilir.`}
            />
        </>
    );
}
