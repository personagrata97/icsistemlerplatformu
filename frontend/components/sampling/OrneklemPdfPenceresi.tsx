import { useMemo, useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { OrneklemDetayi } from '@/lib/orneklem-api';
import { onerilenSutunlar } from '@/lib/sampling';
import { belgeIndir } from '@/lib/belgeler';

/** Örnekleme raporunda hangi sütunların yer alacağı seçilir; seçim ölçütü, kayıt no, tutar ve tarih seçili gelir. İnceleme sonucu her zaman yazılır. */
export default function OrneklemPdfPenceresi({ orneklem, onClose }: { orneklem: OrneklemDetayi; onClose: () => void }) {
    const { showToast } = useToast();
    const tumu = useMemo(() => Object.keys(orneklem.kayitlar[0]?.veri ?? {}), [orneklem]);
    const onerilen = useMemo(() => onerilenSutunlar(orneklem, 7), [orneklem]);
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
            isOpen onClose={onClose} title="PDF Sütunları" altBaslik={orneklem.title} size="lg" isBusy={hazirlaniyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={indir} submitText="PDF İndir" loading={hazirlaniyor} disabled={tumu.length > 0 && !secili.length && 'En az bir sütun seçin.'} />}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <p className="text-sm font-semibold text-slate-700 tabular-nums">{secili.length} / {tumu.length} sütun seçili</p>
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
