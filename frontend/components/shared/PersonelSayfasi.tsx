'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, Edit2, FileText, GraduationCap, User } from 'lucide-react';
import KisiKarti from '@/components/profile/KisiKarti';
import KisiIzinleri from '@/components/shared/KisiIzinleri';
import OzgecmisPenceresi from '@/components/shared/OzgecmisPenceresi';
import EgitimBolumu from '@/components/shared/ozluk/EgitimBolumu';
import OzgecmisBolumu from '@/components/shared/ozluk/OzgecmisBolumu';
import PersonelPenceresi from '@/components/shared/PersonelPenceresi';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useOzluk from '@/hooks/useOzluk';
import useUrlTab from '@/hooks/useUrlTab';
import { EKIP_YONETICISI, ekipApi, type EkipModulu, type EkipUyesi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, formatPhone } from '@/lib/format-utils';

const SEKMELER = ['overview', 'leaves', 'training', 'cv'] as const;

/** Ekipteki bir kişinin bilgileri. Özlük kayıtlarını ve izinleri yalnızca modül yöneticisi görür. */
export default function PersonelSayfasi({ modul, id }: { modul: EkipModulu; id: string }) {
    const [ekip, setEkip] = useState<EkipUyesi[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const { yetkili, user } = useAuth();
    const yukle = useCallback(async () => {
        try { setEkip(await ekipApi.liste(modul)); setHata(null); } catch (e) { setHata(getUserErrorMessage(e, 'Personel okunamadı.')); }
    }, [modul]);
    useEffect(() => { yukle(); }, [yukle]);
    const kisi = ekip?.find(u => u.id === id);
    useKayitBasligi(kisi?.displayName, kisi?.title ?? undefined);

    if (hata) return <EmptyState variant="error" title={hata} action={{ label: 'Yeniden Dene', onClick: yukle }} />;
    if (!ekip) return <LoadingState message="Yükleniyor..." />;
    if (!kisi) return <EmptyState variant="error" title="Bu kişi ekibinizde bulunamadı" />;
    return yetkili(EKIP_YONETICISI[modul]) && user?.id !== kisi.id ? <Yonetici modul={modul} kisi={kisi} ekip={ekip} yenile={yukle} /> : <div className="space-y-6"><KisiKarti kisi={kisi} islemler={<></>} /><Bilgiler kisi={kisi} /></div>;
}

function Bilgiler({ kisi }: { kisi: EkipUyesi }) {
    return (
        <SectionCard title="Personel Bilgileri" icon={<User />}>
            <DetailMetaGrid
                columns={3}
                items={[
                    { label: 'Ünvan', value: kisi.title || '-' }, { label: 'Birim', value: kisi.department || '-' }, { label: 'Rol', value: kisi.roller.join(', ') || '-' },
                    { label: 'Kullanıcı Adı', value: kisi.username }, { label: 'Sicil No', value: kisi.registerNumber || '-' }, { label: 'İşe Başlama Tarihi', value: kisi.jobStartDate ? formatDate(kisi.jobStartDate) : '-' },
                    { label: 'Kurumdaki Süresi', value: kisi.kidem?.kurumda || '-' }, { label: 'Toplam Deneyimi', value: kisi.kidem?.toplam || kisi.kidem?.kurumda || '-' },
                    { label: 'E-posta', value: kisi.email || '-' }, { label: 'Telefon', value: kisi.phoneNumber ? formatPhone(kisi.phoneNumber) : '-' }, { label: 'Durum', value: <StatusBadge value={kisi.isActive ? 'Aktif' : 'Pasif'} /> },
                    ...(kisi.departureDate ? [{ label: 'Pasife Alındığı Tarih', value: formatDate(kisi.departureDate) }] : []),
                    ...(kisi.separationReason ? [{ label: 'Pasife Alma Gerekçesi', value: kisi.separationReason, colSpan: 2 as const }] : []),
                ]}
            />
        </SectionCard>
    );
}

function Yonetici({ modul, kisi, ekip, yenile }: { modul: EkipModulu; kisi: EkipUyesi; ekip: EkipUyesi[]; yenile: () => Promise<void> }) {
    const [sekme, setSekme] = useUrlTab(SEKMELER, 'overview');
    const [pencere, setPencere] = useState<'bilgi' | 'ozgecmis' | null>(null);
    const kanca = useOzluk(kisi.id, kisi.displayName, modul);
    return (
        <div className="space-y-6">
            <KisiKarti
                kisi={kisi} fotografSahibi={kisi.id} onFotograf={yenile}
                islemler={(
                    <>
                        <Button size="sm" variant="secondary" leftIcon={<Download size={16} />} onClick={() => setPencere('ozgecmis')}>Özgeçmiş İndir</Button>
                        {kisi.duzenlenebilir && <Button size="sm" variant="secondary" leftIcon={<Edit2 size={16} />} onClick={() => setPencere('bilgi')}>Düzenle</Button>}
                    </>
                )}
            />
            <div className="overflow-x-auto pb-1">
                <SegmentedTabs
                    activeTab={sekme} onChange={s => setSekme(s as typeof SEKMELER[number])}
                    tabs={[{ id: 'overview', label: 'Bilgiler', icon: User }, { id: 'leaves', label: 'İzinler', icon: Calendar }, { id: 'training', label: 'Eğitim ve Sertifika', icon: GraduationCap }, { id: 'cv', label: 'Özgeçmiş', icon: FileText }]}
                />
            </div>
            {sekme === 'overview' && (
                <>
                    {!kisi.duzenlenebilir && <Alert size="sm" variant="info" title="Bu kişinin başka modülde de görevi var" description="Bilgilerini Ayarlar ekranından sistem yöneticisi değiştirir." />}
                    <Bilgiler kisi={kisi} />
                </>
            )}
            {sekme === 'leaves' && <KisiIzinleri kisi={kisi} vekiller={ekip.filter(u => u.isActive && u.id !== kisi.id && u.department === kisi.department)} />}
            {sekme === 'training' && <EgitimBolumu kanca={kanca} hedefli={modul === 'audit'} />}
            {sekme === 'cv' && <OzgecmisBolumu kanca={kanca} gorevYonetimi={kisi.duzenlenebilir} />}
            {kanca.pencereler}
            {pencere === 'bilgi' && <PersonelPenceresi modul={modul} uye={kisi} onKapat={() => setPencere(null)} onKaydedildi={yenile} />}
            {pencere === 'ozgecmis' && <OzgecmisPenceresi kisi={kisi.id} kisiAdi={kisi.displayName} onKapat={() => setPencere(null)} />}
        </div>
    );
}
