'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertOctagon, CheckCircle2, Clock } from 'lucide-react';
import GeciciSifrePenceresi from '@/components/settings/erisim/GeciciSifrePenceresi';
import YetkiFarki, { CakismaUyarisi } from '@/components/settings/erisim/YetkiFarki';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import StatusBadge from '@/components/ui/StatusBadge';
import { useYetki } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import { TALEP_ADI, talepApi, type YetkiTalebi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';

type Islem = 'ONAYLA' | 'REDDET' | 'GERI_CEK';
const ONAYLAR = {
    ONAYLA: { baslik: 'Talebi Onayla', ileti: 'Bütün onaylar tamamlanınca değişiklik hemen uygulanır.', dugme: 'Onayla', ton: 'success' },
    REDDET: { baslik: 'Talebi Reddet', ileti: 'Değişiklik uygulanmaz. Gerekçeniz isteyen kişiye iletilir.', dugme: 'Reddet', ton: 'danger' },
    GERI_CEK: { baslik: 'Talebi Geri Çek', ileti: 'Talep kapanır, değişiklik uygulanmaz.', dugme: 'Geri Çek', ton: 'warning' },
} as const;

export default function YetkiTalebiSayfasi() {
    const { id } = useParams<{ id: string }>();
    const yetkili = useYetki();
    const { showToast } = useToast();
    const [t, setT] = useState<YetkiTalebi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [islem, setIslem] = useState<Islem | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [sifre, setSifre] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try {
            setT(await talepApi.getir(id));
        } catch (e) {
            setT(null);
            showToast(getUserErrorMessage(e, 'Yetki talebi okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(t && TALEP_ADI[t.tur], t?.hedefAd);

    if (yukleniyor) return <LoadingState message="Yetki talebi yükleniyor..." />;
    if (!t) return <EmptyState icon={AlertOctagon} title="Talep bulunamadı" description="Kayıt yok ya da görme yetkiniz yok." />;

    const calistir = async () => {
        setBekliyor(true);
        try {
            const s = await talepApi.sonuclandir(t.id, islem!, gerekce.trim() || undefined);
            showToast(islem === 'ONAYLA' ? (s.tamam ? 'Talep onaylandı ve uygulandı.' : 'Onayınız kaydedildi. Öteki onay bekleniyor.') : islem === 'REDDET' ? 'Talep reddedildi.' : 'Talep geri çekildi.', 'success');
            if (s.geciciSifre) setSifre(s.geciciSifre);
            setIslem(null);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Talep sonuçlandırılamadı.'), 'error');
        } finally {
            setBekliyor(false);
            yukle();
        }
    };
    const ac = (i: Islem) => { setGerekce(''); setIslem(i); };
    const hedef = t.hedefKullaniciId && yetkili('ADMIN:USER_MANAGE') ? `/settings/users/${t.hedefKullaniciId}` : t.hedefRolId && yetkili('ADMIN:ROLE_MANAGE') ? `/settings/roles/${t.hedefRolId}` : null;
    const hesap = t.tur === 'SIFRE' || t.tur === 'KULLANICI_ADI', onay = islem && ONAYLAR[islem];

    return (
        <div className="kayit-karti space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-72 space-y-1.5">
                    <StatusBadge value={t.durum} />
                    <p className="text-xl font-bold text-slate-900">{hedef ? <KayitBaglantisi href={hedef} ad={t.hedefAd} className="text-xl" /> : t.hedefAd}</p>
                    <p className="text-sm text-slate-600">{t.ozet}</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                    {t.geriCekilir && <Button variant="secondary" onClick={() => ac('GERI_CEK')}>Geri Çek</Button>}
                    {t.onaylanir && <><Button variant="secondary" onClick={() => ac('REDDET')}>Reddet</Button><Button onClick={() => ac('ONAYLA')}>Onayla</Button></>}
                </div>
            </div>
            <DetailMetaGrid columns={3} items={[
                { label: 'Talep Türü', value: TALEP_ADI[t.tur] }, { label: 'İsteyen', value: kimNeZaman(t.isteyen, t.created_at) }, { label: 'Gerekçe', value: t.gerekce },
                ...(t.kararVeren && t.durum !== 'Onaylandı' ? [{ label: t.durum === 'Reddedildi' ? 'Reddeden' : 'Kapatan', value: kimNeZaman(t.kararVeren, t.kararTarihi) }] : []),
                ...(t.kararNotu ? [{ label: t.durum === 'Reddedildi' ? 'Ret Gerekçesi' : 'Not', value: t.kararNotu, colSpan: 2 as const }] : []),
            ]} />
            <section className="space-y-3">
                <p className="text-sm font-bold text-slate-800">Onaylar</p>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {t.onay.map(o => (
                        <li key={o.modul} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                            <span className="flex items-center gap-2 font-semibold text-slate-800">{o.onaylayan ? <CheckCircle2 size={16} className="text-emerald-600" /> : <Clock size={16} className="text-slate-400" />}{o.modul}</span>
                            <span className="text-slate-600">{o.onaylayan ? kimNeZaman(o.onaylayan, o.tarih) : o.kisiler.length ? `Bekleniyor: ${o.kisiler.join(' ya da ')}` : 'Onay verilmedi'}</span>
                        </li>
                    ))}
                </ul>
            </section>
            <CakismaUyarisi cakisma={t.cakisma} />
            {hesap
                ? <p className="text-sm text-slate-600">Kişinin {t.fark.verilen.length} yetkisi olduğu için hesabındaki değişiklik onay ister.{t.tur === 'SIFRE' && t.onaylanir && ' Onayladığınızda geçici şifreyi görürsünüz. Şifreyi kişinin kendisine iletin.'}</p>
                : <YetkiFarki fark={t.fark} />}

            <ConfirmModal
                isOpen={!!onay} onClose={() => setIslem(null)} onConfirm={calistir} isLoading={bekliyor} title={onay?.baslik} message={onay?.ileti} confirmText={onay?.dugme} variant={onay?.ton}
                requireReason={islem === 'REDDET'} reason={gerekce} onReasonChange={setGerekce}
            />
            {sifre && <GeciciSifrePenceresi kisi={t.hedefAd} sifre={sifre} onClose={() => setSifre(null)} />}
        </div>
    );
}
