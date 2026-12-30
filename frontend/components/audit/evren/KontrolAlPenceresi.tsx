'use client';

import React, { useEffect, useState } from 'react';
import { Layers, Library, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import DataTable from '@/components/ui/DataTable';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, type AlinabilirKontrol } from '@/lib/evren';

type Kaynak = 'ENVANTER' | 'HAZIR';
const ACIKLAMA: Record<Kaynak, string> = {
    ENVANTER: 'İç Kontrol biriminin bu birim için tanımladığı kontroller. Eklediğiniz kontrol, son test sonucuyla birlikte envantere bağlı kalır.',
    HAZIR: 'Tasarruf finansman şirketleri için hazırlanmış kontroller. Ekledikten sonra birimin uygulamasına göre düzenleyebilirsiniz.',
};

/** Birime, İç Kontrol envanterinden ya da hazır kontrollerden süreç, risk ve kontrol ekler */
export default function KontrolAlPenceresi({ birimId, altBaslik, onClose, onEklendi }: { birimId: string; altBaslik: string; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [kontroller, setKontroller] = useState<Record<Kaynak, AlinabilirKontrol[]> | null>(null);
    const [kaynak, setKaynak] = useState<Kaynak>('ENVANTER');
    const [secili, setSecili] = useState<Set<string>>(new Set());
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        evrenApi.alinabilir(birimId).then(a => { setKontroller({ ENVANTER: a.envanter, HAZIR: a.hazir }); if (!a.envanter.length) setKaynak('HAZIR'); })
            .catch(e => showToast(getUserErrorMessage(e, 'Kontroller okunamadı.'), 'error'));
    }, [birimId, showToast]);

    const satirlar = kontroller?.[kaynak] ?? [];
    const eklenecek = satirlar.filter(k => !k.ekli && secili.has(k.anahtar)).map(k => k.anahtar);
    const ekle = async () => {
        setBekliyor(true);
        try {
            const { eklenen } = await evrenApi.kontrolleriAl(birimId, kaynak, eklenecek);
            showToast(`${eklenen} kontrol eklendi.`, 'success');
            onEklendi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kontroller eklenemedi.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Hazır Kayıtlardan Ekle" altBaslik={altBaslik} size="2xl" isBusy={bekliyor} sabitYukseklik
            footer={<ModalFooter onCancel={onClose} submitText={eklenecek.length ? `${eklenecek.length} Kontrolü Ekle` : 'Ekle'} loading={bekliyor} disabled={!eklenecek.length && 'En az bir kontrol seçin.'} onSubmit={ekle} />}
        >
            <div className="space-y-4">
                <SegmentedTabs
                    activeTab={kaynak} onChange={k => { setKaynak(k as Kaynak); setSecili(new Set()); }}
                    tabs={[{ id: 'ENVANTER', label: 'İç Kontrol Envanteri', icon: ShieldCheck, count: kontroller?.ENVANTER.length }, { id: 'HAZIR', label: 'Hazır Kontroller', icon: Library, count: kontroller?.HAZIR.length }]}
                />
                <p className="text-sm text-slate-600">{ACIKLAMA[kaynak]}</p>
                <DataTable<AlinabilirKontrol>
                    key={kaynak} data={satirlar} loading={!kontroller} rowKey="anahtar" selectable selectedKeys={secili} onSelectionChange={setSecili}
                    columns={[
                        {
                            key: 'kontrol', header: 'Kontrol', grow: true, align: 'left', render: k => (
                                <div className="space-y-1">
                                    <div className="text-sm font-semibold text-slate-900">{k.kontrol}</div>
                                    {k.aciklama && <div className="text-xs font-normal text-slate-500">{k.aciklama}</div>}
                                    {k.ekli && <Badge size="sm">Bu birimde kayıtlı</Badge>}
                                </div>
                            ),
                        },
                        { key: 'surec', header: 'Süreç', width: '190px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.surec}</span> },
                        { key: 'risk', header: 'Karşıladığı Risk', width: '230px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.risk}</span> },
                    ]}
                    emptyIcon={Layers} emptyTitle="Bu birim için kontrol tanımlanmamış" emptyDescription="Hazır kontrollerden ekleyebilir ya da süreçleri kendiniz yazabilirsiniz."
                />
            </div>
        </Modal>
    );
}
