'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { incelemeApi, NEDEN, type IncelemeNedeni } from '@/lib/inceleme-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Müşteri listesinden açılırsa müşteri bellidir; değilse numarası yazılır. */
export default function YeniIncelemePenceresi({ musteri, onClose, onAcildi }: { musteri?: { no: string; ad: string }; onClose: () => void; onAcildi: (id: string) => void }) {
    const { showToast } = useToast();
    const [b, setB] = useState({ musteriNo: musteri?.no ?? '', neden: '' as IncelemeNedeni | '', aciklama: '' });
    const [bekliyor, setBekliyor] = useState(false);
    const ac = async () => {
        setBekliyor(true);
        try {
            const { id } = await incelemeApi.ac({ musteriNo: b.musteriNo.trim(), neden: b.neden as IncelemeNedeni, aciklama: b.aciklama.trim() });
            showToast('İnceleme açıldı.', 'success');
            onAcildi(id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İnceleme açılamadı.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onClose} title="Yeni İnceleme" altBaslik={musteri?.ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={ac} submitText="İncelemeyi Aç" loading={bekliyor} disabled={eksikler(yazin(b.musteriNo, 'Müşteri numarasını'), !b.neden && 'Neden seçin.', yazin(b.aciklama, 'Açıklamayı', 10))} />}
        >
            <div className="space-y-4">
                {!musteri && <FormInput label="Müşteri No" required maxLength={60} value={b.musteriNo} onChange={e => setB({ ...b, musteriNo: e.target.value })} />}
                <CustomSelect label="Neden" required value={b.neden} onChange={v => setB({ ...b, neden: v as IncelemeNedeni })} options={secenekler(NEDEN).filter(n => n.value !== 'DONEMLIK')} />
                <FormTextarea label="Açıklama" required rows={5} maxLength={4000} helperText="En az 10 karakter" value={b.aciklama} onChange={e => setB({ ...b, aciklama: e.target.value })} />
            </div>
        </Modal>
    );
}
