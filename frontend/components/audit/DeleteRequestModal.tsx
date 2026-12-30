import FormTextarea from '@/components/ui/FormTextarea';
import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';

interface DeleteRequestModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (reason: string, comment: string) => void;
    title: string;
    altBaslik?: string;
    description: string;
}

const REASON_OPTIONS = [
    { value: 'Yanlışlıkla Oluşturuldu', label: 'Yanlışlıkla Oluşturuldu' },
    { value: 'Mükerrer Kayıt', label: 'Mükerrer Kayıt' },
    { value: 'Yanlış Veri Girişi', label: 'Yanlış Veri Girişi' },
    { value: 'Artık Geçerli Değil', label: 'Artık Geçerli Değil' },
    { value: 'Diğer', label: 'Diğer' }
];

export default function DeleteRequestModal({ isOpen, onClose, onConfirm, title, altBaslik, description }: DeleteRequestModalProps) {
    const [reason, setReason] = useState('');
    const [comment, setComment] = useState('');

    const handleSubmit = () => {
        if (!reason) return;
        onConfirm(reason, comment);
        setReason('');
        setComment('');
        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            altBaslik={altBaslik}
            size="sm"
            footer={<ModalFooter onCancel={onClose} onSubmit={handleSubmit} submitText="Talebi Gönder" submitVariant="danger" disabled={!reason && 'Silme gerekçesini seçin.'} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">{description}</p>

                <div>
                    <CustomSelect
                        label="Silme Gerekçesi"
                        options={REASON_OPTIONS}
                        value={reason}
                        onChange={(val) => setReason(val as string)}
                        placeholder="Bir gerekçe seçin"
                    />
                </div>

                <div>
                    <FormTextarea label="Açıklama" className="min-h-[100px]"
                        placeholder="Ek açıklama girin..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                    />
                </div>
            </div>
        </Modal>
    );
}
