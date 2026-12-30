'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { KutuphaneKontrolu } from '@/lib/kontrol';
import { eksikler } from '@/lib/kapali';

/** Hazır kontrollerden seçilenleri bir birimin envanterine ekler */
export default function KutuphanePenceresi({ onClose, onEklendi }: { onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [kontroller, setKontroller] = useState<KutuphaneKontrolu[] | null>(null);
    const [birimler, setBirimler] = useState<string[]>([]);
    const [birim, setBirim] = useState('');
    const [secili, setSecili] = useState<Set<string>>(new Set());
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        Promise.all([kontrolApi.kutuphane(), kontrolApi.formBilgileri()]).then(([k, f]) => { setKontroller(k); setBirimler(f.birimler.map(b => b.birim)); })
            .catch(e => showToast(getUserErrorMessage(e, 'Kontrol kütüphanesi okunamadı.'), 'error'));
    }, [showToast]);

    const kayitli = (k: KutuphaneKontrolu) => k.eklenen.find(e => e.department === birim);
    const eklenecek = (kontroller ?? []).filter(k => secili.has(k.kod) && !kayitli(k));

    const ekle = async () => {
        setBekliyor(true);
        try {
            const { eklenen } = await kontrolApi.kutuphanedenEkle(eklenecek.map(k => ({ kod: k.kod, birim })));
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
            isOpen onClose={onClose} title="Kütüphaneden Ekle" size="2xl" isBusy={bekliyor} sabitYukseklik
            footer={<ModalFooter onCancel={onClose} submitText={eklenecek.length ? `${eklenecek.length} Kontrolü Ekle` : 'Ekle'} loading={bekliyor} disabled={eksikler(!birim && 'Birim seçin.', !eklenecek.length && 'En az bir kontrol seçin.')} onSubmit={ekle} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Tasarruf finansman şirketleri için hazırlanmış kontrollerdir. Eklediğiniz kontrolü envanterde kendi uygulamanıza göre düzenleyebilirsiniz.</p>
                <div className="max-w-md">
                    <CustomSelect label="Kontrolleri Uygulayacak Birim" required placeholder="Birim seçin" value={birim} onChange={v => setBirim(String(v))} options={birimler.map(b => ({ value: b, label: b }))} />
                </div>
                <DataTable<KutuphaneKontrolu>
                    data={kontroller ?? []} loading={!kontroller} rowKey="kod" selectable selectedKeys={secili} onSelectionChange={setSecili}
                    columns={[
                        {
                            key: 'title', header: 'Kontrol', grow: true, align: 'left', render: k => (
                                <div className="space-y-1">
                                    <div className="text-sm font-semibold text-slate-900">{k.title}</div>
                                    <div className="text-xs font-normal text-slate-500">{k.description}</div>
                                    {kayitli(k) && <Badge size="sm">Bu birimde kayıtlı: {kayitli(k)!.code}</Badge>}
                                </div>
                            ),
                        },
                        { key: 'processName', header: 'Süreç', width: '190px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.processName}</span> },
                        { key: 'riskTitle', header: 'Karşıladığı Risk', width: '230px', align: 'left', render: k => <span className="text-sm text-slate-700">{k.riskTitle}</span> },
                    ]}
                    emptyTitle="Kütüphanede kontrol yok"
                />
            </div>
        </Modal>
    );
}
