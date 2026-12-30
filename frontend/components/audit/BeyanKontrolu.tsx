'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import { useAuth } from '@/context/AuthContext';
import { BEYAN, beyanApi, type BeyanDurumu } from '@/lib/beyan-api';

/** Yıllık beyan olmadan da açılan sayfalar: kişinin kendi alanı, kadro bilgileri, bilgi bankası ve etik hat */
const SERBEST = ['/audit/profile', '/audit/staff', '/audit/knowledge-base', '/audit/ethics'];

/** Yıllık bağımsızlık beyanı geçerli değilse denetim sayfası yerine ne yapılacağını gösterir. */
export default function BeyanKontrolu({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || '';
    const router = useRouter();
    const { yetkili } = useAuth();
    const [durum, setDurum] = useState<BeyanDurumu | null>(null);
    const [yuklendi, setYuklendi] = useState(false);
    const serbest = SERBEST.some(y => pathname === y || pathname.startsWith(`${y}/`));
    const teftisYetkisi = yetkili('AUDIT:VIEW');
    const gecerli = durum && (!durum.gerekli || !durum.engel);

    const yenile = useCallback(async () => {
        try {
            setDurum(await beyanApi.durumum());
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

    const kisitli = durum.engel === BEYAN.GOREV_ALAMAZ;
    return (
        <EmptyState
            icon={ShieldAlert}
            title={!durum.durum
                ? `${durum.yil} yılı bağımsızlık beyanınızı henüz vermediniz`
                : kisitli ? 'Beyanınız incelendi, denetimlerde görev alamayacağınıza karar verildi' : 'Bağımsızlık beyanınız inceleniyor'}
            description={!durum.durum
                ? 'Denetim kayıtlarını görebilmek için önce yıllık beyanınızı verin.'
                : kisitli
                    ? `Denetim kayıtlarını göremezsiniz.${durum.not ? ` Gerekçe: ${durum.not}` : ''}`
                    : 'İnceleme bitince denetim kayıtlarını görebilirsiniz.'}
            action={{ label: durum.durum ? 'Beyanlarım' : 'Beyan Ver', onClick: () => router.push('/audit/profile?tab=independence') }}
        />
    );
}
