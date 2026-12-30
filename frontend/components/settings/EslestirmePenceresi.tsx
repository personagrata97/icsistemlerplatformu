'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';

interface Props { baslik: string; ad: string; aciklama: string; alan: string; secenekler: { value: string; label: string; subtitle?: string }[]; uygula: (id: string) => Promise<string>; onClose: () => void; onBitti: () => void }

/** Kayıtlarda geçen ama tanımlı olmayan bir adın listedeki karşılığına bağlanması */
export default function EslestirmePenceresi({ baslik, ad, aciklama, alan, secenekler, uygula, onClose, onBitti }: Props) {
    const { showToast } = useToast();
    const [secim, setSecim] = useState('');
    const [suruyor, setSuruyor] = useState(false);
    const kaydet = async () => {
        setSuruyor(true);
        try {
            showToast(await uygula(secim), 'success');
            onBitti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Eşleştirme yapılamadı.'), 'error');
            setSuruyor(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} size="md" title={baslik} altBaslik={ad} isBusy={suruyor} footer={<ModalFooter onCancel={onClose} submitText="Bağla" loading={suruyor} disabled={!secim && `${alan} seçin.`} onSubmit={kaydet} />}>
            <div className="space-y-4">
                <p className="text-sm text-slate-600">{aciklama}</p>
                <CustomSelect label={alan} required showSearch value={secim} onChange={v => setSecim(String(v))} options={secenekler} />
            </div>
        </Modal>
    );
}
