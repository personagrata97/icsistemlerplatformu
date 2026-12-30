'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Lightbulb } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { ListeAramasi } from '@/components/ui/SearchInput';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useListe from '@/hooks/useListe';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi } from '@/lib/evren';
import { yazin } from '@/lib/kapali';

type Birim = Awaited<ReturnType<typeof evrenApi.eklenebilir>>[number];
type Tur = 'birim' | 'konu';

/** Denetim evrenine organizasyondan birim ya da bir birime ait olmayan denetim konusu ekler */
export default function EvreneEklePenceresi({ onClose, onEklendi }: { onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [tur, setTur] = useState<Tur>('birim');
    const [birimler, setBirimler] = useState<Birim[] | null>(null);
    const [secili, setSecili] = useState<Set<string>>(new Set());
    const [konu, setKonu] = useState({ name: '', description: '' });
    const [bekliyor, setBekliyor] = useState(false);
    const liste = useListe(birimler ?? [], { ara: { birim: b => b.name, birimTuru: b => b.type } });
    useEffect(() => { evrenApi.eklenebilir().then(setBirimler).catch(e => { setBirimler([]); showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'); }); }, [showToast]);

    const ekle = async () => {
        setBekliyor(true);
        try {
            if (tur === 'birim') showToast(`${(await evrenApi.birimleriEkle([...secili])).eklenen} birim denetim evrenine eklendi.`, 'success');
            else { await evrenApi.konuEkle(konu); showToast('Denetim konusu eklendi.', 'success'); }
            onEklendi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt eklenemedi.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Denetim Evrenine Ekle" size="lg" isBusy={bekliyor} sabitYukseklik
            footer={(
                <ModalFooter
                    onCancel={onClose} submitText={tur === 'birim' && secili.size ? `${secili.size} Birimi Ekle` : 'Ekle'} loading={bekliyor} onSubmit={ekle}
                    disabled={tur === 'birim' ? !secili.size && 'En az bir birim seçin.' : yazin(konu.name, 'Konunun adını')}
                />
            )}
        >
            <div className="space-y-4">
                <SegmentedTabs activeTab={tur} onChange={t => setTur(t as Tur)} tabs={[{ id: 'birim', label: 'Birim', icon: Building2, count: birimler?.length }, { id: 'konu', label: 'Denetim Konusu', icon: Lightbulb }]} />
                {tur === 'birim' ? (
                    <>
                        <p className="text-sm text-slate-600">Organizasyonda olup denetim evrenine henüz eklenmemiş birimler listelenir.</p>
                        <ListeAramasi cubuk={liste.cubuk} />
                        <DataTable<Birim>
                            data={liste.satirlar} loading={!birimler} rowKey="id" selectable selectedKeys={secili} onSelectionChange={setSecili} paginated itemsPerPage={10} itemUnit="birim"
                            columns={[
                                { key: 'name', header: 'Birim', grow: true, align: 'left', sortable: true, render: b => <span className="cell-title">{b.name}</span> },
                                { key: 'type', header: 'Tür', width: '180px', sortable: true },
                            ]}
                            emptyIcon={Building2} emptyTitle="Eklenecek birim yok" emptyDescription="Organizasyondaki bütün birimler denetim evreninde." {...liste.tablo}
                        />
                    </>
                ) : (
                    <>
                        <p className="text-sm text-slate-600">Tek bir birime ait olmayan konuları ekleyin: acil durum planı, dış hizmet alımı, kişisel verilerin korunması gibi.</p>
                        <FormInput label="Konunun Adı" required maxLength={200} value={konu.name} onChange={e => setKonu(k => ({ ...k, name: e.target.value }))} />
                        <FormTextarea label="Açıklama" rows={4} maxLength={2000} value={konu.description} onChange={e => setKonu(k => ({ ...k, description: e.target.value }))} />
                    </>
                )}
            </div>
        </Modal>
    );
}
