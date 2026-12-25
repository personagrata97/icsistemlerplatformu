'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertOctagon, History, ShieldCheck, UserRound } from 'lucide-react';
import BekleyenTalep from '@/components/settings/erisim/BekleyenTalep';
import HesapIslemleri from '@/components/settings/erisim/HesapIslemleri';
import { CakismaUyarisi, YetkiGruplari } from '@/components/settings/erisim/YetkiFarki';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import { Avatar } from '@/components/ui/PersonCell';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useKayitBasligi } from '@/context/PageTitleContext';
import { useYetki } from '@/context/AuthContext';
import useUrlTab from '@/hooks/useUrlTab';
import { kullaniciApi, type KullaniciDetayi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, formatDateTime, formatPhone, getPhotoUrl } from '@/lib/format-utils';

export default function KullaniciSayfasi() {
    return <Suspense fallback={<LoadingState message="Kullanıcı yükleniyor..." />}><Kullanici /></Suspense>;
}

function Kullanici() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const yetkili = useYetki();
    const { showToast } = useToast();
    const [u, setU] = useState<KullaniciDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'permissions', 'history'] as const, 'details');
    const yukle = useCallback(async () => {
        try {
            setU(await kullaniciApi.getir(id));
        } catch (e) {
            setU(null);
            showToast(getUserErrorMessage(e, 'Kullanıcı okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(u?.displayName, u?.title ?? undefined);

    if (yukleniyor) return <LoadingState message="Kullanıcı yükleniyor..." />;
    if (!u) return <EmptyState icon={AlertOctagon} title="Kullanıcı bulunamadı" description="Hesap silinmiş olabilir." />;
    return (
        <div className="kayit-karti space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                    <Avatar ad={u.displayName} foto={getPhotoUrl(u.photoUrl ?? undefined)} />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><p className="text-xl font-bold text-slate-900">{u.displayName}</p><StatusBadge value={u.isActive ? 'Aktif' : 'Pasif'} />{u.kilitli && <StatusBadge value="Kilitli" />}</div>
                        <p className="mt-0.5 text-sm text-slate-500">{[u.title, u.department].filter(Boolean).join(' · ') || u.username}</p>
                    </div>
                </div>
                <HesapIslemleri kisi={u} onDegisti={yukle} onSilindi={() => router.replace('/settings/users')} />
            </div>
            <BekleyenTalep bekleyen={u.bekleyen} />

            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'details', label: 'Bilgiler', icon: UserRound }, { id: 'permissions', label: 'Roller ve Yetkiler', icon: ShieldCheck, count: u.yetkiler.length }, { id: 'history', label: 'Geçmiş', icon: History }]}
            />
            {sekme === 'details' && (
                <DetailMetaGrid columns={4} items={[
                    { label: 'Kullanıcı Adı', value: u.username }, { label: 'Hesap Türü', value: u.isAdUser ? 'Şirket hesabı' : 'Yerel hesap' }, { label: 'Son Giriş', value: u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Hiç giriş yapmadı' }, { label: 'Açık Oturum', value: String(u.acikOturum) },
                    { label: 'Birim', value: u.department }, { label: 'Ünvan', value: u.title }, { label: 'Sicil No', value: u.registerNumber }, { label: 'İşe Başlama Tarihi', value: u.jobStartDate && formatDate(u.jobStartDate) },
                    { label: 'E-posta', value: u.email }, { label: 'Telefon', value: u.phoneNumber && formatPhone(u.phoneNumber) }, { label: 'Hesabın Açılışı', value: formatDateTime(u.createdAt) },
                    { label: 'Üzerindeki İşler', value: u.acikIsler.map(i => `${i.sayi} ${i.ad}`).join(', ') || 'Yok' },
                    ...(u.geciciSifreBitis ? [{ label: 'Geçici Şifre', value: `${formatDateTime(u.geciciSifreBitis)} tarihine kadar geçerli` }] : []),
                    ...(u.departureDate ? [{ label: 'Pasife Alındığı Tarih', value: formatDate(u.departureDate) }] : []),
                    ...(u.separationReason ? [{ label: 'Pasife Alma Gerekçesi', value: u.separationReason, colSpan: 2 as const }] : []),
                ]} />
            )}
            {sekme === 'permissions' && (
                <div className="space-y-6">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                        <span className="font-semibold">Roller:</span>
                        {u.roller.length ? u.roller.map(r => (yetkili('ADMIN:ROLE_MANAGE') ? <Link key={r.id} href={`/settings/roles/${r.id}`} className="font-semibold text-primary hover:underline">{r.name}</Link> : <span key={r.id}>{r.name}</span>)) : 'Rol verilmemiş'}
                    </div>
                    <CakismaUyarisi cakisma={u.cakisma} />
                    <YetkiGruplari yetkiler={u.yetkiler} />
                </div>
            )}
            {sekme === 'history' && <HistoryTimeline logs={u.gecmis} emptyMessage="Bu hesapta kayıtlı işlem yok." />}
        </div>
    );
}
