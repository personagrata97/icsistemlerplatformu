'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { raporlar } from '@/lib/raporlar';
import { eksikler, yazin } from '@/lib/kapali';

const BOS = { konu: '', ilgi: '', aciklama: '', sonuc: '' };

export default function BilgiNotuPenceresi({ onClose, onHazir }: { onClose: () => void; onHazir: () => void }) {
    const { showToast } = useToast();
    const [form, setForm] = useState(BOS);
    const [bekliyor, setBekliyor] = useState(false);
    const yaz = (alan: keyof typeof BOS) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [alan]: e.target.value }));

    const hazirla = async () => {
        setBekliyor(true);
        try {
            await raporlar.bilgiNotu({ ...form, ilgi: form.ilgi.trim() || undefined });
            showToast('Bilgi notu hazırlandı.', 'success');
            onHazir();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilgi notu hazırlanamadı.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Yeni Bilgi Notu" size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={hazirla} submitText="Hazırla" submitYetki="AUDIT:EXPORT" loading={bekliyor} disabled={eksikler(yazin(form.konu, 'Konuyu'), yazin(form.aciklama, 'Açıklama ve değerlendirmeyi'), yazin(form.sonuc, 'Sonuç ve öneriyi'))} />}
        >
            <div className="space-y-5">
                <FormInput label="Konu" required maxLength={200} value={form.konu} onChange={yaz('konu')} />
                <FormInput label="İlgi" maxLength={200} value={form.ilgi} onChange={yaz('ilgi')} placeholder="Dayandığı yazı ya da talep" />
                <FormTextarea label="Açıklama ve Değerlendirme" required rows={7} maxLength={10000} value={form.aciklama} onChange={yaz('aciklama')} />
                <FormTextarea label="Sonuç ve Öneri" required rows={4} maxLength={10000} value={form.sonuc} onChange={yaz('sonuc')} />
            </div>
        </Modal>
    );
}
