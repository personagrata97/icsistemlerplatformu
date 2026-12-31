'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Briefcase, Calendar, CalendarClock, Clock, FileText, GraduationCap, LayoutDashboard, Download, Scale } from 'lucide-react';
import IslerimKarti from '@/components/shared/IslerimKarti';
import EgitimBolumu from '@/components/shared/ozluk/EgitimBolumu';
import OzgecmisBolumu from '@/components/shared/ozluk/OzgecmisBolumu';
import SupheBildirDugmesi from '@/components/shared/SupheBildirDugmesi';
import OzgecmisPenceresi from '@/components/shared/OzgecmisPenceresi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DashboardListItem from '@/components/ui/DashboardListItem';
import DashboardWidget from '@/components/ui/DashboardWidget';
import DateDisplay from '@/components/ui/DateDisplay';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import useOzluk from '@/hooks/useOzluk';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { profileApi, terminDurumu, type CalismaAlani, type CalismaModulu, type TerminDurumu } from '@/lib/profile-api';
import BeyanSekmesi from './BeyanSekmesi';
import BilgilerimFormu from './BilgilerimFormu';
import EforSekmesi from './EforSekmesi';
import IzinSekmesi from './IzinSekmesi';
import KayitlarimSekmesi from './KayitlarimSekmesi';
import KisiKarti from './KisiKarti';

const SEKMELER = ['overview', 'records', 'timesheet', 'leaves', 'training', 'cv', 'independence'] as const;
type Sekme = typeof SEKMELER[number];

/** Teftiş, İç Kontrol, Risk ve MASAK modüllerinde aynı ekrandır; modülde olmayan sekme gösterilmez. */
export default function CalismaAlanim({ modul }: { modul: CalismaModulu }) {
    const { showToast } = useToast();
    const yol = usePathname() || '';
    const [alan, setAlan] = useState<CalismaAlani | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const [sekme, setSekme] = useUrlTab<Sekme>(SEKMELER, 'overview');
    const [ozgecmis, setOzgecmis] = useState(false);
    const [suzulen, setSuzulen] = useState<TerminDurumu | null>(null);
    const kanca = useOzluk('ben');

    const yukle = useCallback(async () => {
        try {
            setAlan(await profileApi.calismaAlani(modul));
            setHata(null);
        } catch (e) {
            const metin = getUserErrorMessage(e, 'Çalışma alanınız okunamadı.');
            setHata(metin);
            showToast(metin, 'error');
        }
    }, [modul, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    if (!alan) return hata ? <EmptyState variant="error" icon={AlertTriangle} title={hata} action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;

    const denetimci = modul === 'audit' || modul === 'control';
    const suren = alan.kayitlar.filter(k => !k.bitti);
    const sayi = (t: TerminDurumu) => suren.filter(k => terminDurumu(k) === t).length;
    const terminli = suren.filter(k => terminDurumu(k)).sort((a, b) => a.termin!.localeCompare(b.termin!)).slice(0, 8);
    const kayitlara = (secim?: TerminDurumu) => () => { setSuzulen(secim ?? null); setSekme('records'); };

    return (
        <div className="space-y-6">
            <KisiKarti kisi={alan.profil} fotografSahibi="ben" onFotograf={yukle} />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 max-w-full overflow-x-auto pb-1">
                    <SegmentedTabs
                        activeTab={sekme} onChange={id => { setSuzulen(null); setSekme(id as Sekme); }}
                        tabs={[
                            { id: 'overview', label: 'Genel Bakış', icon: LayoutDashboard },
                            { id: 'records', label: 'Kayıtlarım', icon: Briefcase, count: suren.length },
                            ...(denetimci ? [{ id: 'timesheet', label: 'Efor', icon: Clock }] : []),
                            { id: 'leaves', label: 'İzinler', icon: Calendar },
                            { id: 'training', label: 'Eğitim ve Sertifika', icon: GraduationCap },
                            { id: 'cv', label: 'Özgeçmiş', icon: FileText },
                            ...(modul === 'audit' ? [{ id: 'independence', label: 'Bağımsızlık', icon: Scale }] : []),
                        ]}
                    />
                </div>
                {/* MASAK Uyum çalışanı doğrudan vaka açar. */}
                {modul !== 'sanction' && <SupheBildirDugmesi />}
            </div>

            {sekme === 'overview' && (
                <>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
                        <StatCard title="Süren Kayıtlarım" value={suren.length} icon={Briefcase} onClick={kayitlara()} />
                        <StatCard title="Termini Geçen" value={sayi('Termini Geçen')} tone="danger" icon={AlertTriangle} onClick={kayitlara('Termini Geçen')} />
                        <StatCard title="30 Gün İçinde Dolacak" value={sayi('30 Gün İçinde Dolacak')} tone="warning" icon={CalendarClock} onClick={kayitlara('30 Gün İçinde Dolacak')} />
                    </div>
                    <IslerimKarti isler={alan.isler} modul={modul} />
                    {terminli.length > 0 && (
                        <DashboardWidget title="Geciken ve Yaklaşan Terminler" icon={CalendarClock} className="!h-auto">
                            <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                                {terminli.map(k => (
                                    <DashboardListItem
                                        key={`${k.tur}-${k.id}`} href={k.yol} code={k.kod ?? undefined} title={k.baslik} subtitle={[k.tur, k.birim].filter(Boolean).join(' · ')}
                                        rightContent={<DateDisplay value={k.termin} className={`text-xs font-semibold ${terminDurumu(k) === 'Termini Geçen' ? '!text-red-600' : ''}`} />}
                                    />
                                ))}
                            </div>
                        </DashboardWidget>
                    )}
                </>
            )}
            {sekme === 'records' && <KayitlarimSekmesi termin={suzulen} kayitlar={alan.kayitlar} yenile={yukle} />}
            {sekme === 'timesheet' && denetimci && <EforSekmesi modul={modul} />}
            {sekme === 'leaves' && <IzinSekmesi izin={alan.izin} kisi={alan.profil.displayName} modul={modul} yenile={yukle} />}
            {sekme === 'training' && <EgitimBolumu kanca={kanca} hedefli={modul === 'audit'} />}
            {sekme === 'cv' && (
                <>
                    <BilgilerimFormu
                        key={[alan.profil.phoneNumber, alan.profil.summary, alan.profil.skills, alan.profil.languages].join('|')} kisi={alan.profil} onKaydedildi={yukle}
                        actions={<Button size="sm" variant="secondary" leftIcon={<Download size={16} />} onClick={() => setOzgecmis(true)}>Özgeçmiş İndir</Button>}
                    />
                    <OzgecmisBolumu kanca={kanca} />
                </>
            )}
            {sekme === 'independence' && modul === 'audit' && <BeyanSekmesi />}
            {kanca.pencereler}
            {ozgecmis && <OzgecmisPenceresi kisi="ben" kisiAdi={alan.profil.displayName} onKapat={() => setOzgecmis(false)} />}
        </div>
    );
}
