'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Users } from 'lucide-react';
import EkipIzinleri from '@/components/shared/EkipIzinleri';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import ProgressBar from '@/components/ui/ProgressBar';
import UnitBadge from '@/components/ui/UnitBadge';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { panelApi, type KontrolYoneticiPaneli } from '@/lib/panel';

/** Ekibin izinleri, birimlerin kontrol sonuçları ve ekibin yıl içindeki testleri */
export default function KontrolYoneticiPaneliSayfasi() {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [panel, setPanel] = useState<KontrolYoneticiPaneli | null>(null);
    const [okundu, setOkundu] = useState('');
    const [hata, setHata] = useState(false);
    const yukle = useCallback(async () => {
        try {
            setPanel(await panelApi.kontrolYonetici());
            setOkundu(formatDateTime(new Date()));
            setHata(false);
        } catch (e) {
            setHata(true);
            showToast(getUserErrorMessage(e, 'Panel yüklenemedi.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    if (!panel) return hata ? <EmptyState variant="error" title="Panel yüklenemedi" action={{ label: 'Yeniden Dene', onClick: yukle }} /> : <LoadingState message="Yükleniyor..." />;

    return (
        <div className="space-y-6">
            <PageToolbar noSearch onRefresh={yukle} leftActions={<p className="text-sm font-medium text-slate-500">Son güncelleme: {okundu}</p>} />
            {yetkili('CONTROL:STAFF_MANAGE') && <EkipIzinleri modul="control" />}
            <DataTable
                title={`Birimlerin ${panel.yil} Yılı Kontrol Sonuçları`} icon={Building2} data={panel.birimler} rowKey="ad" paginated itemsPerPage={10} emptyTitle="Bu yıl test ya da açık eksiklik yok" emptyDescription=""
                columns={[
                    { key: 'ad', header: 'Birim', align: 'left', sortable: true, render: b => <UnitBadge name={b.ad} /> },
                    { key: 'test', header: 'Kontrol Testi', sortable: true, render: b => b.test },
                    { key: 'etkin', header: 'Etkin Bulunan', width: '220px', render: b => (b.test ? <ProgressBar value={Math.round((b.etkin / b.test) * 100)} anlam="success" /> : '-') },
                    { key: 'acikEksiklik', header: 'Açık Eksiklik', sortable: true, render: b => b.acikEksiklik },
                ]}
            />
            <DataTable
                title="Ekip" icon={Users} data={panel.ekip} rowKey="id" paginated itemsPerPage={10} emptyTitle="Ekipte kimse yok" emptyDescription=""
                columns={[
                    { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} size="sm" /> },
                    { key: 'test', header: `${panel.yil} Yılı Testleri`, sortable: true, render: k => k.test },
                    { key: 'egitimSaati', header: 'Eğitim Saati', sortable: true, render: k => k.egitimSaati },
                ]}
            />
        </div>
    );
}
