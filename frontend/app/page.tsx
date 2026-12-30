'use client';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import KullaniciMenusu from '@/components/shared/KullaniciMenusu';
import KutlamaPenceresi from '@/components/shared/kutlama/KutlamaPenceresi';
import EmptyState from '@/components/ui/EmptyState';
import { gorunenMenu, ModulKodu, MODULLER } from '@/lib/navigation';
import { useModulAdi } from '@/lib/birim-ekrani';
import Logo from '@/components/ui/Logo';

const KARTLAR: { modul: ModulKodu; renk: { cerceve: string; simge: string; yazi: string } }[] = [
    {
        modul: 'audit',
        renk: { cerceve: 'hover:border-primary', simge: 'bg-primary/10 text-primary group-hover:bg-primary', yazi: 'text-primary' },
    },
    {
        modul: 'control',
        renk: { cerceve: 'hover:border-blue-600', simge: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600', yazi: 'text-blue-600' },
    },
    {
        modul: 'risk',
        renk: { cerceve: 'hover:border-red-600', simge: 'bg-red-50 text-red-600 group-hover:bg-red-600', yazi: 'text-red-600' },
    },
    {
        modul: 'sanction',
        renk: { cerceve: 'hover:border-blue-700', simge: 'bg-blue-50 text-blue-700 group-hover:bg-blue-700', yazi: 'text-blue-700' },
    },
    {
        modul: 'portal',
        renk: { cerceve: 'hover:border-emerald-600', simge: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600', yazi: 'text-emerald-600' },
    },
    {
        modul: 'settings',
        renk: { cerceve: 'hover:border-slate-600', simge: 'bg-slate-100 text-slate-600 group-hover:bg-slate-600', yazi: 'text-slate-600' },
    },
];

export default function Home() {
    const { user, isLoading, yetkili } = useAuth();
    const birimAdi = useModulAdi('portal');

    if (isLoading || !user) {
        return (
            <div className="min-h-screen bg-slate-50/60 flex items-center justify-center">
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    const kartlar = KARTLAR
        .map(k => ({ ...k, simge: MODULLER[k.modul].simge, adres: gorunenMenu(k.modul, yetkili)[0]?.ogeler[0].href }))
        .filter(k => k.adres);

    return (
        <div className="min-h-screen bg-slate-50/60 font-sans text-slate-800">
            <header className="h-[64px] bg-white border-b border-slate-200/80 pr-4 sm:pr-8 flex justify-between items-center shrink-0 shadow-xs">
                <div className="w-[260px] flex items-center justify-center shrink-0">
                    <Logo />
                </div>
                <KullaniciMenusu />
            </header>
            <KutlamaPenceresi />

            <div className="max-w-6xl mx-auto pt-6 px-4 pb-6">
                <h1 className="text-2xl font-extrabold sm:text-3xl text-slate-900 tracking-tight mb-1.5">
                    Hoş Geldiniz, {user?.displayName || user?.username || 'Kullanıcı'}
                </h1>
                <p className="text-slate-600 font-medium mb-6">
                    Pharos İç Sistemler Platformu
                </p>

                {kartlar.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
                        {kartlar.map(({ modul, simge: Simge, adres, renk }) => (
                            <Link
                                key={modul}
                                href={adres}
                                className={`bg-white rounded-2xl shadow-xs border border-slate-200 p-7 transition-all hover:shadow-lg group flex flex-col h-full ${renk.cerceve}`}
                            >
                                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 group-hover:text-white transition-all duration-300 ${renk.simge}`}>
                                    <Simge size={28} />
                                </div>
                                <h2 className="text-xl font-bold text-slate-900 mb-2.5 tracking-tight">{modul === 'portal' ? birimAdi : MODULLER[modul].ad}</h2>
                                <p className="text-slate-600 text-sm mb-5 leading-relaxed">{MODULLER[modul].aciklama}</p>
                                <span className={`inline-flex items-center font-bold group-hover:gap-2 transition-all text-sm mt-auto pt-3 ${renk.yazi}`}>
                                    {modul === 'portal' ? 'Kayıtları Aç' : 'Modülü Aç'} <ArrowRight size={18} className="ml-1" />
                                </span>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <EmptyState title="Açabileceğiniz bir modül yok" description="Yetki tanımlanması için sistem yöneticinize başvurun." />
                )}
            </div>
        </div>
    );
}
