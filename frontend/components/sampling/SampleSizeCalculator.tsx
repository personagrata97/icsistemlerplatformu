import { useState } from 'react';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { sayiCoz } from '@/lib/sampling';
import SampleSizeFields, { VARSAYILAN_PARAMETRELER } from './SampleSizeFields';

export default function SampleSizeCalculator({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const [tur, setTur] = useState('NITELIK');
    const [evren, setEvren] = useState('1000');
    const [tutar, setTutar] = useState('');
    const [parametreler, setParametreler] = useState(VARSAYILAN_PARAMETRELER);
    const parasal = tur === 'PARASAL';

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Örneklem Hesaplayıcı" size="lg" footer={<ModalFooter onCancel={onClose} cancelText="Kapat" />}>
            <div className="space-y-4">
                <SegmentedTabs
                    tabs={[{ id: 'NITELIK', label: 'Sapma Oranına Göre' }, { id: 'PARASAL', label: 'Tutara Göre' }]}
                    activeTab={tur}
                    onChange={setTur}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormInput label="Evrendeki Kayıt Sayısı" type="number" min="1" value={evren} onChange={e => setEvren(e.target.value)} />
                    {parasal && <FormInput label="Evrenin Toplam Tutarı (TL)" inputMode="decimal" value={tutar} onChange={e => setTutar(e.target.value)} />}
                </div>
                <SampleSizeFields
                    key={`${tur}-${evren}-${tutar}`}
                    parasal={parasal}
                    deger={parametreler}
                    onChange={setParametreler}
                    evren={Number(evren) > 0 ? Math.floor(Number(evren)) : undefined}
                    defterDegeri={sayiCoz(tutar)}
                />
            </div>
        </Modal>
    );
}
