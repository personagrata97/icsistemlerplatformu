'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import DevRoleSwitcher from '@/components/DevRoleSwitcher';
import SifreBelirleme from '@/components/shared/SifreBelirleme';
import { useAuth } from '@/context/AuthContext';
import { isUnitOnlyUser, unitPortalTarget } from '@/lib/unit-routing';

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '/';
    const router = useRouter();
    const { user } = useAuth();
    // Birim kullanıcısı her bağlantıdan Birim Portalı'na ulaşır; modül ekranlarını görmez.
    const portalaGider = Boolean(user && isUnitOnlyUser(user.permissions) && unitPortalTarget(pathname, ''));

    useEffect(() => {
        if (!portalaGider) return;
        const hedef = unitPortalTarget(pathname, window.location.search);
        if (hedef) router.replace(hedef);
    }, [portalaGider, pathname, router]);

    return (
        <main className="min-h-screen w-full">
            {user?.sifreDegismeli ? <SifreBelirleme /> : portalaGider ? null : children}
            {process.env.NODE_ENV === 'development' && <DevRoleSwitcher />}
        </main>
    );
}
