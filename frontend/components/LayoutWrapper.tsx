'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import DevRoleSwitcher from '@/components/DevRoleSwitcher';
import SifreBelirleme from '@/components/shared/SifreBelirleme';
import { useAuth } from '@/context/AuthContext';
import { birimAdresi } from '@/lib/navigation';
import { isUnitOnlyUser, unitPortalTarget } from '@/lib/unit-routing';

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '/';
    const router = useRouter();
    const { user, yetkili } = useAuth();
    // Birim çalışanı her bağlantıdan kendi ekranına ulaşır, modül ekranlarını görmez. İç sistemler çalışanında birimine iletilen kayıt kendi modülünde açılır.
    const hedefi = (sorgu: string) => {
        if (!user) return null;
        if (isUnitOnlyUser(user.permissions)) return unitPortalTarget(pathname, sorgu);
        const adres = birimAdresi(pathname, yetkili);
        return adres && adres + sorgu;
    };
    const gidecek = !!hedefi('');

    useEffect(() => {
        const hedef = gidecek && hedefi(window.location.search);
        if (hedef) router.replace(hedef);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gidecek, pathname, router]);

    return (
        <main className="min-h-screen w-full">
            {user?.sifreDegismeli ? <SifreBelirleme /> : gidecek ? null : children}
            {process.env.NODE_ENV === 'development' && <DevRoleSwitcher />}
        </main>
    );
}
