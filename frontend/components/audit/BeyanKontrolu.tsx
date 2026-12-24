'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';

/** Yıllık beyan olmadan da açılan sayfalar: kişinin kendi alanı, kadro bilgileri, bilgi bankası ve etik hat */
const SERBEST = ['/audit/profile', '/audit/staff', '/audit/knowledge-base', '/audit/ethics'];

type Durum = Awaited<ReturnType<typeof auditApi.getMyIndependenceStatus>>;

/** Yıllık bağımsızlık beyanı yürürlükte değilse denetim sayfası yerine ne yapılacağını gösterir. */
export default function BeyanKontrolu({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '';
    const router = useRouter();
    const { yetkili } = useAuth();
    const [durum, setDurum] = useState<Durum | null>(null);
    const [yuklendi, setYuklendi] = useState(false);
    const serbest = SERBEST.some(y => pathname === y || pathname.startsWith(`${y}/`));
    const teftisYetkisi = yetkili('AUDIT:VIEW');
    const gecerli = durum && (!durum.gerekli || durum.durum === 'Onaylandı');

    const yenile = useCallback(async () => {
        try {
            setDurum(await auditApi.getMyIndependenceStatus());
        } catch {
            // Durum okunamazsa sayfa açılır; asıl engel sunucudadır.
            setDurum(null);
        } finally {
            setYuklendi(true);
        }
    }, []);

    useEffect(() => {
        if (teftisYetkisi && !serbest && !gecerli) yenile();
    }, [teftisYetkisi, serbest, gecerli, pathname, yenile]);

    if (serbest || !teftisYetkisi || gecerli) return <>{children}</>;
    if (!yuklendi) return <LoadingState message="Yükleniyor..." />;
    if (!durum) return <>{children}</>;

    const kisitli = durum.durum === 'Sorun Var' || durum.durum === 'Reddedildi';
    return (
        <EmptyState
            icon={ShieldAlert}
            title={!durum.durum
                ? `${durum.yil} yılı bağımsızlık beyanınızı henüz vermediniz`
                : kisitli ? 'Bağımsızlık beyanınız hakkında kısıt kararı var' : 'Bağımsızlık beyanınız yönetici incelemesinde'}
            description={!durum.durum
                ? 'Denetim kayıtlarını görebilmek için önce yıllık beyanınızı verin.'
                : kisitli
                    ? `Kısıt kalkmadan denetim kayıtlarını göremezsiniz.${durum.not ? ` Yönetici notu: ${durum.not}` : ''}`
                    : 'İnceleme tamamlanınca denetim kayıtlarını görebilirsiniz.'}
            action={{ label: durum.durum ? 'Beyanımı Gör' : 'Beyan Ver', onClick: () => router.push('/audit/profile?tab=independence') }}
        />
    );
}
