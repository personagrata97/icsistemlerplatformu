'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { ListeAramasi } from '@/components/ui/SearchInput';
import StatusBadge from '@/components/ui/StatusBadge';
import { TestSonuclari } from '@/components/audit/evren/Surecler';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, surecRiski, type KontrolSatiri } from '@/lib/evren';

interface Props {
    birimId: string;
    /** Programda zaten bulunan kontroller listelenmez */
    haricIds: string[];
    altBaslik: string;
    onClose: () => void;
    onEkle: (kontroller: string[]) => void;
}

/** Denetlenen birimin kontrollerinden çalışma programına test adımı ekler */
export default function ControlPickerModal({ birimId, haricIds, altBaslik, onClose, onEkle }: Props) {
    const { showToast } = useToast();
    const [kontroller, setKontroller] = useState<KontrolSatiri[] | null>(null);
    const [secili, setSecili] = useState<Set<string>>(new Set());
    const liste = useListe((kontroller ?? []).filter(k => !haricIds.includes(k.id)), { ara: { kontrol: k => k.name, surec: k => k.surec, risk: k => k.risk.name } });
    useEffect(() => {
        evrenApi.kontroller(birimId).then(setKontroller).catch(e => { setKontroller([]); showToast(getUserErrorMessage(e, 'Kontroller okunamadı.'), 'error'); });
    }, [birimId, showToast]);

    return (
        <Modal
            isOpen onClose={onClose} title="Kontrol Ekle" altBaslik={altBaslik} size="2xl"
            footer={<ModalFooter onCancel={onClose} submitText={secili.size ? `${secili.size} Kontrolü Ekle` : 'Ekle'} disabled={!secili.size && 'En az bir kontrol seçin.'} onSubmit={() => { onEkle([...secili]); onClose(); }} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Seçtiğiniz her kontrol için bir test adımı açılır. Listede olmayan kontrolü <Link href={`/audit/universe/${birimId}?tab=surecler`} className="font-semibold text-primary hover:underline">birimin sayfasından</Link> ekleyebilirsiniz.</p>
                <ListeAramasi cubuk={liste.cubuk} />
                <DataTable<KontrolSatiri>
                    data={liste.satirlar} loading={!kontroller} rowKey="id" selectable selectedKeys={secili} onSelectionChange={setSecili} paginated itemsPerPage={10} itemUnit="kontrol"
                    columns={[
                        {
                            key: 'name', header: 'Kontrol', sortable: true, grow: true, align: 'left', render: k => (
                                <div className="min-w-0"><div className="cell-title">{k.name}</div><div className="mt-0.5 text-xs font-normal text-slate-500">{[k.type, k.frequency].filter(Boolean).join(' · ')}</div></div>
                            ),
                        },
                        { key: 'surec', header: 'Süreç', width: '180px', align: 'left', sortable: true, render: k => <span className="text-sm text-slate-700">{k.surec}</span> },
                        { key: 'risk.name', header: 'Karşıladığı Risk', width: '220px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.risk.name}</span> },
                        { key: 'seviye', header: 'Risk Seviyesi', type: 'risk', width: '130px', sortable: true, sortValue: k => (k.risk.olasilik ?? 0) * (k.risk.etki ?? 0), render: k => <StatusBadge type="risk" value={surecRiski(k.risk)} /> },
                        { key: 'sonTest', header: 'Son Test', width: '210px', align: 'left', sortable: false, render: k => <TestSonuclari kontrol={k} /> },
                    ]}
                    emptyIcon={Layers} emptyTitle="Eklenecek kontrol yok" emptyDescription="Birimin bütün kontrolleri programda ya da birime henüz kontrol tanımlanmamış." {...liste.tablo}
                />
            </div>
        </Modal>
    );
}
