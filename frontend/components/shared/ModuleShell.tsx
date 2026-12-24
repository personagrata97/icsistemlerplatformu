'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useAcikKayit } from '@/context/PageTitleContext';
import { gorunenMenu, ModulKodu, MODULLER, sayfaBul, sayfaYetkisi } from '@/lib/navigation';
import { AccessDeniedState } from '@/components/ui/EmptyState';
import KutlamaPenceresi from '@/components/shared/kutlama/KutlamaPenceresi';
import KutlamaSeridi from '@/components/shared/kutlama/KutlamaSeridi';
import LoadingState from '@/components/ui/LoadingState';
import ModuleHeader from './ModuleHeader';
import ModuleSidebar from './ModuleSidebar';
import '@/app/platform-shell.css';

/** Bütün modüllerin ortak çerçevesi: menü, üst çubuk, sayfa yetkisi ve içerik alanı. */
export default function ModuleShell({ modul, children }: { modul: ModulKodu; children: React.ReactNode }) {
    const pathname = usePathname() || '';
    const router = useRouter();
    const { user, isLoading, yetkili } = useAuth();
    const kayit = useAcikKayit();
    const sayfa = sayfaBul(pathname);
    const baslik = sayfa?.ad ?? MODULLER[modul].ad;
    // Geniş ekranda menü açık başlar ve düğme kapatır; dar ekranda kapalı başlar ve düğme açar.
    const [degisti, setDegisti] = useState(false);
    const menu = gorunenMenu(modul, yetkili);
    const ogeler = menu.flatMap(g => g.ogeler);
    // Modülün ilk sayfası kullanıcıya kapalıysa açabildiği ilk sayfaya geçilir.
    const kok = `/${modul}`;
    const kokTanimli = MODULLER[modul].menu.some(g => g.ogeler.some(o => o.href === kok));
    const yonlen = pathname === kok && kokTanimli && ogeler.length > 0 && !ogeler.some(o => o.href === kok) ? ogeler[0].href : null;

    const icerik = () => {
        if (isLoading || !user || yonlen) return <LoadingState message="Yükleniyor..." />;
        if (menu.length === 0 || !yetkili(...sayfaYetkisi(modul, pathname))) return <AccessDeniedState onBack={() => router.push('/')} />;
        // Ekip kutlamaları modülün ilk ekranında ve Çalışma Alanım'da görünür.
        return <>{(pathname === kok || pathname === `${kok}/profile`) && <KutlamaSeridi modul={modul} />}{children}</>;
    };

    useEffect(() => {
        if (yonlen) router.replace(yonlen);
    }, [yonlen, router]);

    useEffect(() => { document.title = `${baslik} | ${MODULLER[modul].ad} | Pharos`; }, [baslik, modul, pathname]);

    useEffect(() => {
        if (window.matchMedia('(max-width: 1023px)').matches) setDegisti(false);
    }, [pathname]);

    return (
        <div id="app" className="app-container">
            <div className="app-body">
                {menu.length > 0 && (
                    <>
                        <div className={`sidebar-wrapper ${degisti ? 'toggled' : ''} h-full z-40 bg-white shrink-0`}>
                            <ModuleSidebar modul={modul} menu={menu} />
                        </div>
                        <div className="sidebar-overlay" aria-hidden="true" onClick={() => setDegisti(false)} />
                    </>
                )}
                <main className="main-content">
                    <ModuleHeader
                        title={baslik}
                        menuKapali={degisti}
                        subtitle={kayit || sayfa?.aciklama}
                        simge={sayfa?.simge}
                        onToggleSidebar={() => setDegisti(d => !d)}
                        hideSidebarToggle={menu.length === 0}
                    />
                    <div className="content-area">{icerik()}</div>
                </main>
            </div>
            <KutlamaPenceresi />
        </div>
    );
}
