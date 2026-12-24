'use client';

import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { useToast } from '@/components/Toast';
import { auditApi, type DenetimToplantisi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';

export const TOPLANTI_TURLERI: Record<string, string> = { OPENING: 'Açılış Toplantısı', INTERIM: 'Ara Toplantı', CLOSING: 'Kapanış Toplantısı' };

/** Yerel saatle YYYY-AA-GGTSS:DD */
const yerelZaman = (tarih?: string | null): string => {
    const t = tarih ? new Date(tarih) : new Date();
    return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function ToplantiModal({ audit, toplanti, onClose, onKaydedildi }: { audit: any; toplanti?: DenetimToplantisi; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [form, setForm] = useState({
        type: toplanti?.type ?? 'OPENING', title: toplanti?.title ?? TOPLANTI_TURLERI.OPENING, gun: yerelZaman(toplanti?.meetingDate).slice(0, 10), saat: yerelZaman(toplanti?.meetingDate).slice(11), status: toplanti?.status ?? 'Planlandı',
        location: toplanti?.location ?? '', attendees: toplanti?.attendees ?? '', agenda: toplanti?.agenda ?? '', minutes: toplanti?.minutes ?? '',
    });
    const [bekliyor, setBekliyor] = useState(false);
    const gerceklesti = form.status === 'Gerçekleşti';
    const yaz = (alan: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [alan]: e.target.value });

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { gun, saat, ...alanlar } = form;
            const veri = { ...alanlar, meetingDate: new Date(`${gun}T${saat}`).toISOString() };
            if (toplanti) await auditApi.updateAuditMeeting(audit.id, toplanti.id, veri);
            else await auditApi.createAuditMeeting(audit.id, veri);
            showToast(toplanti ? 'Toplantı güncellendi.' : 'Toplantı eklendi.', 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Toplantı kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen size="lg" isBusy={bekliyor} onClose={onClose} title={toplanti ? 'Toplantıyı Düzenle' : 'Yeni Toplantı'} altBaslik={audit.title}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText="Kaydet" loading={bekliyor} disabled={!form.title.trim() || !form.gun || !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.saat) || (gerceklesti && !form.minutes.trim())} />}
        >
            <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect
                        label="Tür" required value={form.type} options={Object.entries(TOPLANTI_TURLERI).map(([value, label]) => ({ value, label }))}
                        onChange={v => setForm({ ...form, type: v as string, title: form.title === TOPLANTI_TURLERI[form.type] ? TOPLANTI_TURLERI[v as string] : form.title })}
                    />
                    <CustomSelect label="Durum" required value={form.status} options={['Planlandı', 'Gerçekleşti', 'İptal'].map(v => ({ value: v, label: v }))} onChange={v => setForm({ ...form, status: v as string })} />
                    <DatePicker label="Tarih" required value={form.gun} onChange={v => setForm({ ...form, gun: v })} />
                    <FormInput label="Saat" required inputMode="numeric" maxLength={5} placeholder="14:30" value={form.saat} onChange={yaz('saat')} />
                    <FormInput label="Başlık" required maxLength={300} value={form.title} onChange={yaz('title')} />
                    <FormInput label="Yer" maxLength={300} placeholder="Toplantı salonu ya da çevrim içi" value={form.location} onChange={yaz('location')} />
                </div>
                <FormTextarea label="Katılımcılar" rows={2} maxLength={4000} value={form.attendees} onChange={yaz('attendees')} />
                <FormTextarea label="Gündem" rows={3} maxLength={4000} value={form.agenda} onChange={yaz('agenda')} />
                <FormTextarea label="Görüşülenler ve Kararlar" required={gerceklesti} rows={6} maxLength={20000} value={form.minutes} onChange={yaz('minutes')} />
            </div>
        </Modal>
    );
}
