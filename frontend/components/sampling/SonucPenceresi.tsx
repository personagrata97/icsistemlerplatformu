import { useState } from 'react';
import type { AkisPenceresi } from '@/components/ui/AkisIslemleri';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { orneklemApi, type OrneklemDetayi, type OrneklemIslemi } from '@/lib/orneklem-api';
import { kanaatAdi, KANAATLER } from '@/lib/sampling';
import { eksikler, yazin } from '@/lib/kapali';

/** Müfettişin kanaati. Hesaplanan sonuç seçili gelir; farklı kanaat gerekçe ister. */
export default function SonucPenceresi({ orneklem: o, bekliyor, kapat, calistir }: { orneklem: OrneklemDetayi } & Pick<AkisPenceresi<OrneklemIslemi, { islemler: OrneklemDetayi['islemler'] }>, 'bekliyor' | 'kapat' | 'calistir'>) {
    const { oneri, cumle } = o.sonuc;
    const [kanaat, setKanaat] = useState<string>(o.conclusions ?? oneri ?? '');
    const [metin, setMetin] = useState(o.testResult ?? '');
    const gerekceli = kanaat !== '' && kanaat !== oneri;

    return (
        <Modal
            isOpen onClose={kapat} title="Örneklem Sonucu" altBaslik={o.title} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} onSubmit={() => calistir('SONUCU_KAYDET', () => orneklemApi.sonuc(o.id, kanaat, metin.trim()))} loading={bekliyor} disabled={eksikler(!kanaat && 'Kanaatinizi seçin.', gerekceli && yazin(metin, 'Değerlendirmenizi', 20))} />}
        >
            <div className="space-y-4">
                <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-700">{cumle}</p>
                <CustomSelect label="Kanaatiniz" required value={kanaat} onChange={v => setKanaat(v as string)} options={KANAATLER} placeholder="Kanaat seçin" />
                {oneri && gerekceli && <p className="text-sm text-amber-700">Hesaplanan sonuç &quot;{kanaatAdi(oneri)}&quot;. Neden farklı düşündüğünüzü yazın.</p>}
                <FormTextarea label="Değerlendirme" required={gerekceli} rows={4} maxLength={4000} value={metin} onChange={e => setMetin(e.target.value)} helperText={gerekceli ? 'En az 20 karakter' : undefined} placeholder="Aykırılıkların ortak nedeni, tekrarlanıp tekrarlanmadığı" />
            </div>
        </Modal>
    );
}
