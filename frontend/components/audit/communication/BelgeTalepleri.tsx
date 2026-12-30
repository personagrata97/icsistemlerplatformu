'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FileText, Plus } from 'lucide-react';
import BelgeIstePenceresi from '@/components/audit/communication/BelgeIstePenceresi';
import BelgeTalebiPenceresi from '@/components/audit/communication/BelgeTalebiPenceresi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable, { type Column } from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { belgeTalebiApi, type BelgeTalebi } from '@/lib/belge-talebi-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';

/** Son gün; geçtiyse altında yazar */
export const TalepSonGunu = ({ t }: { t: { sonTarih: string; gecikti: boolean } }) => <span className={t.gecikti ? 'font-bold text-red-700' : ''}>{formatDate(t.sonTarih)}{t.gecikti && <span className="block text-xs">Gecikti</span>}</span>;

/** Denetimde birimlerden istenen belgeler. Hiç talep yoksa ve istenemiyorsa bölüm görünmez. */
export default function BelgeTalepleri({ denetimId, onDegisti }: { denetimId: string; onDegisti: () => void }) {
    const { showToast } = useToast(), istenen = useSearchParams().get('talep');
    const [veri, setVeri] = useState<{ duzenlenebilir: boolean; items: BelgeTalebi[] } | null>(null);
    const [yeni, setYeni] = useState(false), [acik, setAcik] = useState<string | null>(null), acilan = useRef<string | null>(null);

    const oku = useCallback(() => belgeTalebiApi.liste(denetimId).then(setVeri).catch(h => showToast(getUserErrorMessage(h, 'Belge talepleri okunamadı.'), 'error')), [denetimId, showToast]);
    useEffect(() => { oku(); }, [oku]);
    // Bildirimden gelince ilgili talebin penceresi bir kez açılır.
    useEffect(() => {
        if (!istenen || acilan.current === istenen || !veri?.items.some(t => t.id === istenen)) return;
        acilan.current = istenen;
        setAcik(istenen);
    }, [istenen, veri]);

    const talep = veri?.items.find(t => t.id === acik), degisti = () => { oku(); onDegisti(); };
    if (!veri || (!veri.items.length && !veri.duzenlenebilir)) return null;

    const sutunlar: Column<BelgeTalebi>[] = [
        { key: 'ad', header: 'Belge', align: 'left', grow: true, sortable: true, render: t => <div className="min-w-0"><p className="cell-title">{t.ad}</p>{t.aciklama && <p className="cell-subtitle">{t.aciklama}</p>}</div> },
        { key: 'birim', header: 'Birim', align: 'left', sortable: true, width: '220px', render: t => <div className="min-w-0"><p>{t.birim}</p>{t.kisi && <p className="text-xs text-slate-500">{t.kisi}</p>}</div> },
        { key: 'sonTarih', header: 'Son Gün', type: 'date', sortable: true, width: '130px', render: t => <TalepSonGunu t={t} /> },
        { key: 'durum', header: 'Durum', sortable: true, width: '170px', render: t => <StatusBadge value={t.durum} size="sm" /> },
        { key: 'actions', render: t => <TableActions items={[{ islem: 'incele', onClick: () => setAcik(t.id) }]} /> },
    ];
    return (
        <>
            <DataTable
                title="Belge Talepleri" description="Birimlerden istenen belgeler ve gelen yanıtlar" icon={FileText}
                rightElement={veri.duzenlenebilir && <Button size="sm" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} onClick={() => setYeni(true)}>Belge İste</Button>}
                data={veri.items} columns={sutunlar} rowKey="id" onRowClick={t => setAcik(t.id)} paginated itemsPerPage={10}
                emptyIcon={FileText} emptyTitle="Belge talebi yok" emptyDescription="Birimden belge istediğinizde birim dosyayı buraya yükler."
            />
            {yeni && <BelgeIstePenceresi denetimId={denetimId} onClose={() => setYeni(false)} onIstendi={() => { setYeni(false); degisti(); }} />}
            {talep && <BelgeTalebiPenceresi denetimId={denetimId} talep={talep} duzenlenebilir={veri.duzenlenebilir} onClose={() => setAcik(null)} onDegisti={degisti} />}
        </>
    );
}
