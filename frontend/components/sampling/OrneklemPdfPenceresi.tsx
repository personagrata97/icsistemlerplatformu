import { useMemo, useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { onerilenKolonlar, secilenKayitlar, type Orneklem } from '@/lib/sampling';
import { belgeIndir } from '@/lib/belgeler';

/** Örnekleme raporunda hangi kolonların yer alacağı seçilir; sonuç, seçim ölçütü, kayıt no, tutar ve tarih seçili gelir. */
export default function OrneklemPdfPenceresi({ orneklem, onClose }: { orneklem: Orneklem; onClose: () => void }) {
    const { showToast } = useToast();
    const kayitlar = useMemo(() => secilenKayitlar(orneklem), [orneklem]);
    const tumu = useMemo(() => Object.keys(kayitlar[0] ?? {}), [kayitlar]);
    const onerilen = useMemo(() => onerilenKolonlar(orneklem, kayitlar), [orneklem, kayitlar]);
    const [secili, setSecili] = useState(onerilen);
    const [hazirlaniyor, setHazirlaniyor] = useState(false);

    const degistir = (ad: string, var_: boolean) => setSecili(tumu.filter(k => (k === ad ? var_ : secili.includes(k))));

    const indir = async () => {
        setHazirlaniyor(true);
        try {
            await belgeIndir.orneklem(orneklem.id, secili);
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'PDF oluşturulamadı.'), 'error');
        } finally {
            setHazirlaniyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="PDF Kolonları" altBaslik={orneklem.title} size="lg" isBusy={hazirlaniyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={indir} submitText="PDF İndir" loading={hazirlaniyor} disabled={!secili.length} />}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <p className="text-sm font-semibold text-slate-700 tabular-nums">{secili.length} / {tumu.length} kolon seçili</p>
                <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setSecili(onerilen)}>Önerilenler</Button>
                    <Button variant="secondary" size="sm" onClick={() => setSecili(tumu)}>Tümü</Button>
                </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {tumu.map(ad => <Checkbox key={ad} checked={secili.includes(ad)} onChange={v => degistir(ad, v)} label={ad} />)}
            </div>
        </Modal>
    );
}
