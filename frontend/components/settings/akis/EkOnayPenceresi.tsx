import { useState } from 'react';
import Alert from '@/components/ui/Alert';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import type { AkisRolu, EkOnay } from '@/lib/is-akisi-api';

/** Bir işlemden önce alınacak ek onayın adı ve onu verebilecek roller */
export default function EkOnayPenceresi({ onay, islemAdi, roller, onKapat, onTamam }: { onay: EkOnay; islemAdi: string; roller: AkisRolu[]; onKapat: () => void; onTamam: (o: EkOnay) => void }) {
    const [form, setForm] = useState(onay);
    const secilen = roller.filter(r => form.roller.includes(r.kod));
    const kisi = secilen.reduce((t, r) => t + r.kisiSayisi, 0);
    return (
        <Modal
            isOpen onClose={onKapat} title="Ek Onay" altBaslik={`"${islemAdi}" işleminden önce`} size="md"
            footer={<ModalFooter onCancel={onKapat} submitText="Tamam" disabled={form.ad.trim().length < 3 || !kisi} onSubmit={() => onTamam({ ...form, ad: form.ad.trim() })} />}
        >
            <div className="space-y-4">
                <FormInput label="Onayın Adı" required maxLength={60} placeholder="Örneğin: İkinci Gözetim Onayı" value={form.ad} onChange={e => setForm({ ...form, ad: e.target.value })} />
                <CustomSelect
                    label="Onayı Verecek Rol" required isMulti value={form.roller} onChange={v => setForm({ ...form, roller: [v].flat() })}
                    options={roller.map(r => ({ value: r.kod, label: r.ad, subtitle: r.kisiSayisi ? `${r.kisiSayisi} kişi` : 'Bu rolde kimse yok', disabled: !r.kisiSayisi }))}
                />
                <p className="text-sm text-slate-600">Birden çok rol seçilirse birinin onayı yeterlidir. Kaydı hazırlayan bu onayı veremez; onayı veren kişi de &quot;{islemAdi}&quot; işlemini yapamaz.</p>
                {kisi === 1 && <Alert size="sm" variant="warning" title="Bu onayı tek kişi verebilir" description="Aynı kaydın sonraki onayını veremez, izinli olduğu günlerde kayıtlar bekler. Mümkünse ikinci bir rol seçin." />}
                {secilen.length > 0 && !secilen.some(r => r.gizliGorur) && <Alert size="sm" title="Gizli denetimler" description="Seçilen rol, gizli bir denetimi yalnızca o denetimde görevliyse açabilir ve onaylayabilir." />}
            </div>
        </Modal>
    );
}
