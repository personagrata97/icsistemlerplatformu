'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, SearchCheck } from 'lucide-react';
import { TalepSonGunu } from '@/components/audit/communication/BelgeTalepleri';
import BelgeGonderPenceresi from '@/components/portal/BelgeGonderPenceresi';
import DataTable, { type Column } from '@/components/ui/DataTable';
import { ErrorState } from '@/components/ui/EmptyState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useListe, { type Suzgec } from '@/hooks/useListe';
import { BELGE_TALEBI, birimTalebiApi, type BirimTalebi } from '@/lib/belge-talebi-api';
import { getUserErrorMessage } from '@/lib/error-utils';

const GECIKEN = 'Geciken', BITEN: string[] = [BELGE_TALEBI.ALINDI, BELGE_TALEBI.ALINAMADI, BELGE_TALEBI.GERI_CEKILDI];

/** Denetim için birimden istenen belgeler; birim dosyayı buradan gönderir */
export default function BelgeTalepleriPage() {
    const cokBirimli = (useAuth().user?.birimler.length ?? 0) > 1;
    const [talepler, setTalepler] = useState<BirimTalebi[] | null>(null), [hata, setHata] = useState<string | null>(null), [acik, setAcik] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try {
            setTalepler(await birimTalebiApi.liste());
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Belge talepleri okunamadı.'));
        }
    }, []);
    useEffect(() => { yukle(); }, [yukle]);

    const liste = useListe(talepler ?? [], {
        ara: { dokuman: t => t.ad, denetim: t => t.denetim },
        suzgec: {
            ...(cokBirimli ? { birim: { deger: (t: BirimTalebi) => t.birim } } : {} as { birim: Suzgec<BirimTalebi> }),
            durum: { deger: t => [t.durum, ...(t.gecikti ? [GECIKEN] : [])], secenekler: [...Object.values(BELGE_TALEBI), GECIKEN].map(d => ({ value: d, label: d })) },
        },
        yenile: yukle,
    });
    const kart = (...d: string[]) => ({ value: talepler ? liste.say('durum', d) : '-', ...liste.kart('durum', d) });
    const talep = talepler?.find(t => t.id === acik);
    const sutunlar: Column<BirimTalebi>[] = [
        { key: 'ad', header: 'Belge', align: 'left', grow: true, sortable: true, render: t => <div className="min-w-0"><p className="cell-title">{t.ad}</p>{t.aciklama && <p className="cell-subtitle">{t.aciklama}</p>}</div> },
        { key: 'denetim', header: 'Denetim', align: 'left', sortable: true, width: '260px', render: t => <div className="min-w-0">{t.denetim && <p>{t.denetim}</p>}<p className="text-xs text-slate-500">{[`İsteyen: ${t.isteyen}`, cokBirimli && t.birim].filter(Boolean).join(' · ')}</p></div> },
        { key: 'sonTarih', header: 'Son Gün', type: 'date', sortable: true, width: '130px', render: t => <TalepSonGunu t={t} /> },
        { key: 'durum', header: 'Durum', sortable: true, width: '170px', render: t => <StatusBadge value={t.durum} size="sm" /> },
        { key: 'actions', render: t => <TableActions items={[{ islem: 'incele', onClick: () => setAcik(t.id) }]} /> },
    ];
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Beklenen" icon={FileText} tone="warning" {...kart(BELGE_TALEBI.BEKLENIYOR)} />
                <StatCard title="Geciken" icon={AlertTriangle} tone="danger" {...kart(GECIKEN)} />
                <StatCard title="İncelenen" icon={SearchCheck} {...kart(BELGE_TALEBI.INCELENIYOR)} />
                <StatCard title="Sonuçlanan" icon={CheckCircle2} tone="success" {...kart(...BITEN)} />
            </div>
            <PageToolbar cubuk={liste.cubuk} />
            {hata ? <ErrorState message={hata} onRetry={yukle} /> : (
                <DataTable
                    data={liste.satirlar} columns={sutunlar} loading={!talepler} rowKey="id" onRowClick={t => setAcik(t.id)} paginated itemsPerPage={15}
                    emptyIcon={FileText} emptyTitle="Biriminizden istenen belge yok" emptyDescription="Belge istendiğinde burada görünür ve bildirim alırsınız." {...liste.tablo}
                />
            )}
            {talep && <BelgeGonderPenceresi talep={talep} onClose={() => setAcik(null)} onGonderildi={() => { setAcik(null); yukle(); }} />}
        </div>
    );
}
