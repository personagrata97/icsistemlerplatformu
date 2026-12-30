'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kagitApi, sablonApi, type Sablon } from '@/lib/kagit-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Hazır bir şablondan çalışma kâğıdı açar. */
export default function SablonSecimi({ denetimId, onClose, onAcildi }: { denetimId: string; onClose: () => void; onAcildi: (id: string) => void }) {
    const { showToast } = useToast();
    const [sablonlar, setSablonlar] = useState<Sablon[] | null>(null);
    const [secilen, setSecilen] = useState('');
    const [baslik, setBaslik] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        sablonApi.liste().then(l => { setSablonlar(l); setSecilen(l[0]?.id ?? ''); }).catch(e => { setSablonlar([]); showToast(getUserErrorMessage(e, 'Şablonlar yüklenemedi.'), 'error'); });
    }, [showToast]);

    const ac = async () => {
        setBekliyor(true);
        try {
            const { id } = await kagitApi.sablondanEkle(denetimId, secilen, baslik.trim());
            showToast('Çalışma kâğıdı oluşturuldu.', 'success');
            onAcildi(id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Çalışma kâğıdı oluşturulamadı.'), 'error');
            setBekliyor(false);
        }
    };
    const sablon = sablonlar?.find(s => s.id === secilen);
    return (
        <Modal isOpen onClose={onClose} title="Şablondan Başla" size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Oluştur" loading={bekliyor} disabled={eksikler(!sablon && 'Şablon seçin.', yazin(baslik, 'Başlığı'))} onSubmit={ac} />}>
            <div className="space-y-5">
                <div>
                    <CustomSelect label="Şablon" value={secilen} onChange={v => setSecilen(v as string)} placeholder="Şablonlar yükleniyor" bekle={!sablonlar} options={(sablonlar ?? []).map(s => ({ value: s.id, label: `${s.ad} (${s.tur})` }))} />
                    {sablon?.aciklama && <p className="text-xs text-slate-500 mt-1.5">{sablon.aciklama}</p>}
                </div>
                <FormInput label="Başlık" required maxLength={300} placeholder="Örneğin: Kasa sayımı" value={baslik} onChange={e => setBaslik(e.target.value)} />
            </div>
        </Modal>
    );
}
