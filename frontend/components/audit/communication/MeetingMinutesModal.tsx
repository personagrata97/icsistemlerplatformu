'use client';

import React, { useState } from 'react';
import { Users, Presentation, Clock } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { useToast } from '@/components/Toast';

interface MeetingMinutesModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
    auditDetails: any;
    initialData?: any;
}

const toDateTimeLocalValue = (val?: string | Date | null): string => {
    const d = val ? new Date(val) : new Date();
    const safe = isNaN(d.getTime()) ? new Date() : d;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}T${pad(safe.getHours())}:${pad(safe.getMinutes())}`;
};

export default function MeetingMinutesModal({ isOpen, onClose, onSubmit, auditDetails, initialData }: MeetingMinutesModalProps) {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        type: initialData?.type || 'OPENING',
        title: initialData?.title || 'Açılış Toplantısı',
        meetingDate: toDateTimeLocalValue(initialData?.meetingDate),
        location: initialData?.location || '',
        attendees: initialData?.attendees || '',
        agenda: initialData?.agenda || '',
        minutes: initialData?.minutes || '',
        status: initialData?.status || 'Gerçekleşti'
    });

    React.useEffect(() => {
        if (isOpen && initialData) {
            setFormData({
                type: initialData.type || 'OPENING',
                title: initialData.title || 'Açılış Toplantısı',
                meetingDate: toDateTimeLocalValue(initialData.meetingDate),
                location: initialData.location || '',
                attendees: initialData.attendees || '',
                agenda: initialData.agenda || '',
                minutes: initialData.minutes || '',
                status: initialData.status || 'Gerçekleşti'
            });
        } else if (isOpen) {
            setFormData({
                type: 'OPENING',
                title: 'Açılış Toplantısı',
                meetingDate: toDateTimeLocalValue(),
                location: '',
                attendees: '',
                agenda: '',
                minutes: '',
                status: 'Gerçekleşti'
            });
        }
    }, [isOpen, initialData]);

    const handleTypeChange = (type: string) => {
        let title = 'Ara Toplantı';
        if (type === 'OPENING') title = 'Açılış Toplantısı';
        if (type === 'CLOSING') title = 'Kapanış Toplantısı';
        setFormData({ ...formData, type, title });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (formData.type === 'OPENING' && auditDetails?.status === 'Devam Ediyor') {
            const meetingTime = new Date(formData.meetingDate).getTime();
            if (meetingTime > Date.now() + 3600000) { // 1 hour buffer
                showToast('Saha çalışmasına ("Devam Ediyor") geçilmiş bir denetimde, ileri tarihli bir Açılış Toplantısı planlanamaz. Lütfen geçmiş veya bugünkü bir tarih giriniz.', 'error');
                return;
            }
        }

        setLoading(true);
        try {
            await onSubmit(formData);
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Saha Görevi Toplantısı / Tutanak"
            size="lg"
            footer={
                <div className="flex justify-end gap-3 w-full">
                    <Button variant="secondary" onClick={onClose} disabled={loading}>
                        İptal
                    </Button>
                    <Button onClick={handleSubmit} isLoading={loading}>
                        Kaydet
                    </Button>
                </div>
            }
        >
            <form id="meetingMinutesForm" onSubmit={handleSubmit} className="space-y-6">

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="form-group">
                        <CustomSelect
                            label="Toplantı Aşaması"
                            value={formData.type}
                            onChange={(val) => handleTypeChange(val as string)}
                            options={[
                                { value: 'OPENING', label: 'Açılış Toplantısı (Ön Görüşme)' },
                                { value: 'INTERIM', label: 'Denetim Sırası / Süreç Toplantısı' },
                                { value: 'CLOSING', label: 'Kapanış Toplantısı (Bulgu Mutabakatı)' }
                            ]}
                        />
                    </div>
                    <div className="form-group">
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Tarih</label>
                        <FormInput
                            type="datetime-local"
                            required
                            className="form-input"
                            value={formData.meetingDate}
                            onChange={e => setFormData({ ...formData, meetingDate: e.target.value })}
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="form-group">
                        <label className="flex items-center gap-1.5 text-xs font-semibold leading-5 text-slate-700 mb-1.5"><Users size={16} /> Katılımcılar (Özet)</label>
                        <FormTextarea
                            className="form-textarea"
                            rows={2}
                            placeholder="Alp Yılmaz (Müfettiş), Kerem (Birim Müdürü)..."
                            value={formData.attendees}
                            onChange={e => setFormData({ ...formData, attendees: e.target.value })}
                        />
                    </div>
                    <FormInput
                        label="Konum / Platform"
                        placeholder="Genel Müdürlük Toplantı Salonu / Teams"
                        value={formData.location}
                        onChange={e => setFormData({ ...formData, location: e.target.value })}
                        leftIcon={<Clock size={16} />}
                    />
                </div>

                <FormInput
                    label="Toplantı Gündemi"
                    placeholder="Örn: Bulgularda tespit edilen istisnai durumların yönetime sorulması..."
                    value={formData.agenda}
                    onChange={e => setFormData({ ...formData, agenda: e.target.value })}
                />

                <FormTextarea
                    label="Toplantı Tutanakları / Alınan Kararlar"
                    required
                    rows={5}
                    placeholder="Yönetim tespit edilen bulguları kabul etmiştir. Gecikme faizi hesaplamalarındaki sistemsel hatalar düzeltilecektir..."
                    value={formData.minutes}
                    onChange={e => setFormData({ ...formData, minutes: e.target.value })}
                />

                <div className="form-group">
                    <CustomSelect
                        label="Kayıt Durumu"
                        value={formData.status}
                        onChange={(val) => setFormData({ ...formData, status: val as string })}
                        options={[
                            { value: 'Planlandı', label: 'Planlandı (İleri Tarihli)' },
                            { value: 'Gerçekleşti', label: 'Gerçekleşti (Tutanak Kaydedildi)' }
                        ]}
                    />
                </div>

            </form>
        </Modal>
    );
}
