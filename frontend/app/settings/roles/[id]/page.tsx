'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertOctagon, Edit2, History, ShieldCheck, Users } from 'lucide-react';
import BekleyenTalep from '@/components/settings/erisim/BekleyenTalep';
import RolPenceresi from '@/components/settings/erisim/RolPenceresi';
import YetkiKaydi from '@/components/settings/erisim/YetkiKaydi';
import { CakismaUyarisi } from '@/components/settings/erisim/YetkiFarki';
import YetkiSecimi from '@/components/settings/erisim/YetkiSecimi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import IslemMenusu from '@/components/ui/IslemMenusu';
import KaydetCubugu from '@/components/ui/KaydetCubugu';
import LoadingState from '@/components/ui/LoadingState';
import PersonCell from '@/components/ui/PersonCell';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useYetki } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import useUrlTab from '@/hooks/useUrlTab';
import { rolApi, type RolDetayi, type RolYetkisi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { getPhotoUrl } from '@/lib/format-utils';
import { ISLEMLER } from '@/lib/islemler';

const imza = (l: RolYetkisi[]) => l.map(y => `${y.permissionId}${y.scope}`).sort().join();
export default function RolSayfasi() {
    return <Suspense fallback={<LoadingState message="Rol yükleniyor..." />}><Rol /></Suspense>;
}

function Rol() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const yetkili = useYetki();
    const { showToast } = useToast();
    const [r, setR] = useState<RolDetayi | null>(null);
    const [secili, setSecili] = useState<RolYetkisi[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [pencere, setPencere] = useState<'ad' | 'kaydet' | 'pasif' | 'etkin' | 'sil' | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [sekme, setSekme] = useUrlTab(['permissions', 'people', 'history'] as const, 'permissions');
    const yukle = useCallback(async () => {
        try {
            const yeni = await rolApi.getir(id);
            setR(yeni);
            setSecili(yeni.yetkiler);
        } catch (e) {
            setR(null);
            showToast(getUserErrorMessage(e, 'Rol okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(r?.name);
    const degisti = !!r && imza(secili) !== imza(r.yetkiler);
    useAyrilmaUyarisi(degisti);

    if (yukleniyor) return <LoadingState message="Rol yükleniyor..." />;
    if (!r) return <EmptyState icon={AlertOctagon} title="Rol bulunamadı" description="Rol silinmiş olabilir." />;

    const bitti = () => { setPencere(null); yukle(); };
    const ONAYLAR = {
        pasif: { baslik: 'Rolü Pasife Al', ileti: `${r.name} kimseye verilemez. Yetkileri saklanır, yeniden etkinleştirilebilir.`, dugme: 'Pasife Al', ton: 'danger' as const, bitti: 'Rol pasife alındı.', yap: () => rolApi.durum(id, false, gerekce.trim()) },
        etkin: { baslik: 'Rolü Etkinleştir', ileti: `${r.name} yeniden kullanıcılara verilebilir.`, dugme: 'Etkinleştir', ton: 'info' as const, bitti: 'Rol etkinleştirildi.', yap: () => rolApi.durum(id, true, gerekce.trim()) },
        sil: { baslik: 'Rolü Sil', ileti: `${r.name} hiçbir kullanıcıda yok. Rol ve yetki seçimleri silinecek.`, dugme: 'Sil', ton: 'danger' as const, bitti: 'Rol silindi.', yap: () => rolApi.sil(id, gerekce.trim()) },
    };
    const onay = pencere && pencere in ONAYLAR ? ONAYLAR[pencere as keyof typeof ONAYLAR] : null;
    const calistir = async () => {
        setBekliyor(true);
        try {
            await onay!.yap();
            showToast(onay!.bitti, 'success');
            if (pencere === 'sil') router.replace('/settings/roles'); else bitti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const satirlar = ([['etkin', 'etkinlestir'], ['pasif', 'pasifeAl'], ['sil', 'sil']] as const).filter(([i]) => r.islemler[i]).map(([i, kod]) => ({ anahtar: kod, ...ISLEMLER[kod], onClick: () => { setGerekce(''); setPencere(i); } }));
    // Rolün yetkili olduğu modüller üstte görünür; sıra, seçim yapılırken değişmez.
    const moduldeVar = new Set(r.katalog.filter(k => r.yetkiler.some(y => y.permissionId === k.id)).map(k => k.modul));
    const katalog = [...r.katalog].sort((a, b) => Number(moduldeVar.has(b.modul)) - Number(moduldeVar.has(a.modul)));
    const varsayilanFarkli = !!r.varsayilan && imza(r.varsayilan) !== imza(secili);

    return (
        <div className="kayit-karti space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-72">
                    <div className="flex flex-wrap items-center gap-2"><p className="text-xl font-bold text-slate-900">{r.name}</p><StatusBadge value={r.aktif ? 'Aktif' : 'Pasif'} /></div>
                    <p className="mt-1 text-sm text-slate-500">{[r.description, r.hazir && 'Hazır rol'].filter(Boolean).join(' · ')}</p>
                    {!r.aktif && r.pasifNedeni && <p className="mt-1 text-sm text-slate-600">Pasife alma gerekçesi: {r.pasifNedeni}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    {r.islemler.ad && <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={() => setPencere('ad')}>Düzenle</Button>}
                    {satirlar.length > 0 && <IslemMenusu gorunum="dugme" satirlar={satirlar} />}
                </div>
            </div>
            <BekleyenTalep bekleyen={r.bekleyen} />
            {r.kendisi && <Alert size="sm" title="Bu rol sizde de var" description="Yetkilerini başka bir sistem yöneticisi değiştirebilir." />}
            <CakismaUyarisi cakisma={r.cakisma} />

            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'permissions', label: 'Yetkiler', icon: ShieldCheck, count: r.yetkiler.length }, { id: 'people', label: 'Kişiler', icon: Users, count: r.kisiler.length }, { id: 'history', label: 'Geçmiş', icon: History }]}
            />
            {sekme === 'permissions' && (
                <>
                    {r.islemler.duzenle && varsayilanFarkli && (
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
                            <span>Yetkiler, rolün ilk hâlinden farklı.</span>
                            <Button size="sm" variant="secondary" onClick={() => setSecili(r.varsayilan!)}>İlk Hâline Döndür</Button>
                        </div>
                    )}
                    <YetkiSecimi katalog={katalog} secili={secili} onChange={r.islemler.duzenle ? setSecili : undefined} />
                    {degisti && <KaydetCubugu bekliyor={false} onVazgec={() => setSecili(r.yetkiler)} onKaydet={() => setPencere('kaydet')} />}
                </>
            )}
            {sekme === 'people' && (
                <DataTable
                    data={r.kisiler} rowKey="id" itemUnit="kişi" paginated itemsPerPage={20} emptyIcon={Users} emptyTitle="Bu rol kimseye verilmemiş"
                    onRowClick={yetkili('ADMIN:USER_MANAGE') ? k => router.push(`/settings/users/${k.id}`) : undefined}
                    columns={[
                        { key: 'displayName', header: 'Kullanıcı', grow: true, align: 'left', baslik: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} avatarUrl={getPhotoUrl(k.photoUrl ?? undefined)} /> },
                        { key: 'department', header: 'Birim', width: '260px', align: 'left' }, { key: 'isActive', header: 'Durum', width: '120px', render: k => <StatusBadge value={k.isActive ? 'Aktif' : 'Pasif'} /> },
                    ]}
                />
            )}
            {sekme === 'history' && <HistoryTimeline logs={r.gecmis} emptyMessage="Bu rolde kayıtlı işlem yok." />}

            {pencere === 'ad' && <RolPenceresi rol={r} onClose={() => setPencere(null)} onKaydedildi={bitti} />}
            {pencere === 'kaydet' && <YetkiKaydi rol={r} yetkiler={secili} onClose={() => setPencere(null)} onDegisti={bitti} />}
            <ConfirmModal isOpen={!!onay} onClose={() => setPencere(null)} onConfirm={calistir} isLoading={bekliyor} title={onay?.baslik} message={onay?.ileti} confirmText={onay?.dugme} variant={onay?.ton} requireReason reason={gerekce} onReasonChange={setGerekce} />
        </div>
    );
}
