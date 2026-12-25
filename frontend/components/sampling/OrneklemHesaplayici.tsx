import { useState } from 'react';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import BuyuklukAlanlari, { ILK_BUYUKLUK } from './BuyuklukAlanlari';

/** Örneklem oluşturmadan kaç kayıt incelemek gerektiğini hesaplar. */
export default function OrneklemHesaplayici({ onClose }: { onClose: () => void }) {
    const [tur, setTur] = useState('ORAN');
    const [evren, setEvren] = useState('1000');
    const [tutar, setTutar] = useState('');
    const [deger, setDeger] = useState(ILK_BUYUKLUK);
    const parasal = tur === 'TUTAR';

    return (
        <Modal isOpen onClose={onClose} title="Örneklem Hesaplayıcı" size="lg" footer={<ModalFooter onCancel={onClose} />}>
            <div className="space-y-4">
                <SegmentedTabs tabs={[{ id: 'ORAN', label: 'Aykırı Kayıt Sayısına Göre' }, { id: 'TUTAR', label: 'Hatalı Tutara Göre' }]} activeTab={tur} onChange={setTur} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput label="Toplam Kayıt Sayısı" type="number" min="1" value={evren} onChange={e => setEvren(e.target.value)} />
                    {parasal && <MoneyInput label="Toplam Tutar" required value={tutar} onChange={e => setTutar(e.target.value)} />}
                </div>
                <BuyuklukAlanlari parasal={parasal} deger={deger} onChange={setDeger} evren={Math.floor(Number(evren)) || undefined} evrenTutari={Number(tutar) || null} />
            </div>
        </Modal>
    );
}
