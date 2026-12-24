import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormTextarea from '@/components/ui/FormTextarea';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormField from '@/components/ui/FormField';
import { STAFF_LEAVE_TYPE_OPTIONS, STAFF_LEAVE_STATUS_OPTIONS } from '@/lib/leave-types';

interface LeaveModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (leaveData: any) => void;
    initialData?: any;
    isViewMode?: boolean;
    staffList?: any[]; // For proxy selection
    currentStaffId?: string; // Eklenen özellik: İzin giren kişinin id'si
}

const LeaveModal: React.FC<LeaveModalProps> = ({ isOpen, onClose, onSave, initialData, isViewMode, staffList = [], currentStaffId }) => {
    const [leaveForm, setLeaveForm] = useState<any>({
        type: '',
        startDate: '',
        endDate: '',
        status: 'Planlandı',
        description: '',
        proxyUserId: ''
    });

    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                setLeaveForm({
                    ...initialData,
                    startDate: initialData.startDate ? new Date(initialData.startDate).toISOString().split('T')[0] : '',
                    endDate: initialData.endDate ? new Date(initialData.endDate).toISOString().split('T')[0] : '',
                });
            } else {
                setLeaveForm({
                    type: '',
                    startDate: '',
                    endDate: '',
                    status: 'Planlandı',
                    description: '',
                    proxyUserId: ''
                });
            }
        }
    }, [isOpen, initialData]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(leaveForm);
    };

    const proxyOptions = staffList
        .filter(s => s.id !== currentStaffId) // Kişi kendine vekalet edemez
        .map(s => ({ value: s.id, label: s.displayName || s.name || s.username }));

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={initialData ? (isViewMode ? 'İzin ve Görevlendirme Detayı' : 'İzin / Geçici Görevlendirme Düzenle') : 'Yeni İzin veya Geçici Görevlendirme Ekle'}
            size="2xl"
            footer={isViewMode
                ? <ModalFooter onCancel={onClose} />
                : <ModalFooter onCancel={onClose} submitType="submit" submitForm="leave-form" submitText="Kaydet" />}
        >
            <form id="leave-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
                <FormField label="Kayıt Türü (İzin / Geçici Görevlendirme)" required>
                    <CustomSelect
                        value={leaveForm.type}
                        onChange={val => setLeaveForm({ ...leaveForm, type: val as string })}
                        options={STAFF_LEAVE_TYPE_OPTIONS}
                        disabled={isViewMode}
                        placeholder="İzin veya Geçici Görevlendirme Türü Seçiniz"
                    />
                </FormField>

                <div className="grid grid-cols-2 gap-4">
                    <FormField label="Başlangıç Tarihi" required>
                        <DatePicker
                            value={leaveForm.startDate}
                            onChange={(val) => setLeaveForm({ ...leaveForm, startDate: val })}
                            disabled={isViewMode}
                        />
                    </FormField>
                    <FormField label="Bitiş Tarihi" required>
                        <DatePicker
                            value={leaveForm.endDate}
                            onChange={(val) => setLeaveForm({ ...leaveForm, endDate: val })}
                            disabled={isViewMode}
                        />
                    </FormField>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField label="Vekalet Edecek Kişi">
                        <CustomSelect
                            value={leaveForm.proxyUserId || ''}
                            onChange={val => setLeaveForm({ ...leaveForm, proxyUserId: val as string })}
                            options={proxyOptions}
                            disabled={isViewMode}
                            placeholder="Vekil Seçiniz (Opsiyonel)"
                        />
                    </FormField>
                    <FormField label="Durum">
                        <CustomSelect
                            value={leaveForm.status}
                            onChange={val => setLeaveForm({ ...leaveForm, status: val as string })}
                            options={STAFF_LEAVE_STATUS_OPTIONS}
                            disabled={isViewMode}
                        />
                    </FormField>
                </div>

                <FormTextarea
                    label="Açıklama (Opsiyonel)"
                    value={leaveForm.description || ''}
                    onChange={e => setLeaveForm({ ...leaveForm, description: e.target.value })}
                    disabled={isViewMode}
                    placeholder="İzin detayları, acil durumda ulaşılacak telefon vb."
                    className="min-h-[80px]"
                />
            </form>
        </Modal>
    );
};

export default LeaveModal;
