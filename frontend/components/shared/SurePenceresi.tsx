'use client';

import React, { useState } from 'react';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { eksikler, yazin } from '@/lib/kapali';

/** Birime verilen son tarihi gerekçeyle değiştirme penceresi */
export default function SurePenceresi({ baslik, altBaslik, tarih: eski, bekliyor, onClose, onKaydet }: {
    baslik: string; altBaslik: string; tarih: string | null; bekliyor: boolean; onClose: () => void; onKaydet: (sure: { tarih: string; gerekce: string }) => void;
}) {
    const ilk = eski?.slice(0, 10) ?? '';
    const [tarih, setTarih] = useState(ilk);
    const [gerekce, setGerekce] = useState('');
    return (
        <Modal
            isOpen onClose={onClose} title={baslik} altBaslik={altBaslik} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksikler(!tarih ? 'Son yanıt tarihini seçin.' : tarih === ilk && 'Tarihi değiştirmediniz.', yazin(gerekce, 'Gerekçeyi', 10))} onSubmit={() => onKaydet({ tarih, gerekce })} />}
        >
            <div className="space-y-4">
                <DatePicker label="Son Yanıt Tarihi" required value={tarih} onChange={setTarih} />
                <FormTextarea label="Gerekçe" required rows={3} maxLength={2000} helperText="En az 10 karakter" value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}
