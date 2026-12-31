'use client';

import { useCallback, useEffect, useState } from 'react';
import EkipIzinleri from '@/components/shared/EkipIzinleri';
import { useToast } from '@/components/Toast';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime } from '@/lib/format-utils';
import { IZIN_YONETICISI, type IzinModulu } from '@/lib/izin-api';

interface YoneticiPaneliProps<T> {
    modul: IzinModulu;
    oku: () => Promise<T>;
    /** Yöneticinin önce göreceği işler */
    ust?: (panel: T, yenile: () => Promise<void>) => React.ReactNode;
    /** Birimlerin ve ekibin tabloları */
    children: (panel: T, yenile: () => Promise<void>) => React.ReactNode;
}

/** Dört modülün Yönetici Paneli: önce ilgilenilecek işler, sonra ekibin izinleri, en altta birimlerin ve ekibin durumu */
export default function YoneticiPaneli<T>({ modul, oku, ust, children }: YoneticiPaneliProps<T>) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [panel, setPanel] = useState<T | null>(null);
    const [okundu, setOkundu] = useState('');
    const [hata, setHata] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setPanel(await oku());
            setOkundu(formatDateTime(new Date()));
            setHata(false);
        } catch (e) {
            setHata(true);
            showToast(getUserErrorMessage(e, 'Panel yüklenemedi.'), 'error');
        }
    }, [oku, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    if (!panel) return hata ? <EmptyState variant="error" title="Panel yüklenemedi" action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;
    return (
        <div className="space-y-6">
            <PageToolbar noSearch onRefresh={yukle} leftActions={<p className="text-sm font-medium text-slate-500">Son güncelleme: {okundu}</p>} />
            {ust?.(panel, yukle)}
            {yetkili(IZIN_YONETICISI[modul]) && <EkipIzinleri modul={modul} />}
            {children(panel, yukle)}
        </div>
    );
}
