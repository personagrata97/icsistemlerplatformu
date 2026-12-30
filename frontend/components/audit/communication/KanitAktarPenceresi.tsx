'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler } from '@/lib/kapali';
import type { KanitHedefi, KanitYerleri } from '@/lib/yazisma-api';

/** Kanıtın eklenebileceği bir bulgu ya da test adımı var mı */
export const kanitYeriVar = (y?: KanitYerleri | null) => !!y && y.bulgular.length + y.adimlar.length > 0;

/** E-postanın ya da birimden gelen belgenin bulguya veya test adımına kanıt olarak eklenmesi */
export default function KanitAktarPenceresi({ altBaslik, yerler, parcalar, ekle, onClose, onEklendi }: {
    altBaslik: string; yerler: KanitYerleri; parcalar: { value: string; label: string; subtitle?: string }[];
    ekle: (hedef: KanitHedefi, parca: string) => Promise<unknown>; onClose: () => void; onEklendi: () => void;
}) {
    const { showToast } = useToast();
    const secenekler = [
        ...yerler.bulgular.map(b => ({ value: `bulgu:${b.id}`, label: b.title, subtitle: ['Bulgu', b.code].filter(Boolean).join(' · ') })),
        ...yerler.adimlar.map(a => ({ value: `adim:${a.id}`, label: a.title, subtitle: `Test adımı · ${a.program}` })),
    ];
    const [yer, setYer] = useState(secenekler.length === 1 ? secenekler[0].value : ''), [parca, setParca] = useState(parcalar[0]?.value ?? ''), [aciklama, setAciklama] = useState(''), [bekliyor, setBekliyor] = useState(false);
    const gonder = async () => {
        setBekliyor(true);
        try {
            const id = yer.slice(yer.indexOf(':') + 1);
            await ekle({ ...(yer.startsWith('bulgu:') ? { bulguId: id } : { adimId: id }), aciklama: aciklama.trim() || undefined }, parca);
            showToast('Kanıt eklendi.', 'success');
            onEklendi();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Kanıt eklenemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            key="kanit" isOpen size="lg" isBusy={bekliyor} onClose={onClose} title="Kanıt Olarak Ekle" altBaslik={altBaslik}
            footer={<ModalFooter onCancel={onClose} onSubmit={gonder} submitText="Ekle" loading={bekliyor} disabled={eksikler(!yer && 'Kanıtın ekleneceği bulguyu ya da test adımını seçin.', !parca && 'Dosyayı seçin.')} />}
        >
            <div className="space-y-4">
                <CustomSelect label="Bulgu ya da Test Adımı" required showSearch placeholder="Seçin" value={yer} onChange={v => setYer(String(v ?? ''))} options={secenekler} />
                <CustomSelect label="Dosya" required placeholder="Dosya seçin" value={parca} onChange={v => setParca(String(v ?? ''))} options={parcalar} />
                <FormTextarea label="Açıklama" rows={3} maxLength={2000} value={aciklama} onChange={x => setAciklama(x.target.value)} />
            </div>
        </Modal>
    );
}
