import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';

interface EditPlanModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: { title: string; description: string; status: string }) => void;
    initialData: { title: string; description: string; status: string };
}

export default function EditPlanModal({
    isOpen,
    onClose,
    onSave,
    initialData
}: EditPlanModalProps) {
    const [formData, setFormData] = useState(initialData);

    useEffect(() => {
        if (isOpen) {
            setFormData(initialData);
        }
    }, [isOpen, initialData]);

    const handleSave = () => {
        onSave(formData);
    };

    if (!isOpen) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Planı Düzenle"
            size="lg"
            footer={<ModalFooter onCancel={onClose} onSubmit={handleSave} submitText="Kaydet" />}
        >
            <div className="space-y-4">
                <FormInput
                    label="Plan Başlığı"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
                <FormTextarea
                    label="Açıklama"
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
                <div>
                    <CustomSelect
                        label="Durum"
                        value={formData.status}
                        onChange={(val) => setFormData({ ...formData, status: val as string })}
                        options={[
                            { value: 'Taslak', label: 'Taslak' },
                            { value: 'Onay Bekliyor', label: 'Onay Bekliyor' },
                            ...(initialData?.status === 'Onaylandı' ? [{ value: 'Onaylandı', label: 'Onaylandı' }] : []),
                            { value: 'İptal', label: 'İptal' }
                        ]}
                    />
                </div>
            </div>
        </Modal>
    );
}
