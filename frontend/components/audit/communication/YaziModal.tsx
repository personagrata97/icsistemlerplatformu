'use client';

import React, { useState } from 'react';
import { Download } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { useToast } from '@/components/Toast';
import { auditApi, type DenetimYazisi } from '@/lib/audit-api';
import { YAZI_TURLERI, yaziTaslagi, yaziTuruAdi } from '@/lib/audit-official-letters';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';

/** Resmî yazı: hazır metin türüne göre gelir, değiştirilebilir; PDF'te penceredeki metin yer alır. */
export default function YaziModal({ audit, personel, yazi, tur, onClose, onKaydedildi }: {
    audit: any; personel: any[]; yazi?: DenetimYazisi; tur: string; onClose: () => void; onKaydedildi: () => void;
}) {
    const { showToast } = useToast();
    const [form, setForm] = useState(() => {
        const type = yazi?.type === 'NOTIFICATION' ? 'OPENING_SCOPE_LETTER' : yazi?.type ?? tur;
        return yazi ? { type, subject: yazi.subject, content: yazi.content, status: yazi.status } : { type, ...yaziTaslagi(type, audit, personel), status: 'Taslak' };
    });
    const [bekliyor, setBekliyor] = useState(false);
    const [pdf, setPdf] = useState(false);

    /** Tür değişince hazır metin gelir; kullanıcının yazdığı metin ezilmez. */
    const turDegistir = (type: string) => {
        const eski = yaziTaslagi(form.type, audit, personel);
        const degismemis = !form.content.trim() || (form.content === eski.content && form.subject === eski.subject);
        setForm({ ...form, type, ...(degismemis ? yaziTaslagi(type, audit, personel) : {}) });
    };

    const kaydet = async () => {
        setBekliyor(true);
        try {
            if (yazi) await auditApi.updateAuditCommunication(audit.id, yazi.id, form);
            else await auditApi.createAuditCommunication(audit.id, form);
            showToast(yazi ? 'Resmî yazı güncellendi.' : 'Resmî yazı eklendi.', 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Resmî yazı kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const pdfIndir = async () => {
        setPdf(true);
        try {
            await belgeIndir.yazi(audit.id, { ad: form.type === 'OTHER' ? form.subject : yaziTuruAdi(form.type), metin: form.content });
        } catch (e) {
            showToast(getUserErrorMessage(e, 'PDF hazırlanamadı.'), 'error');
        } finally {
            setPdf(false);
        }
    };
    const eksik = !form.subject.trim() || !form.content.trim();

    return (
        <Modal
            isOpen size="lg" isBusy={bekliyor} onClose={onClose} title={yazi ? 'Resmî Yazıyı Düzenle' : 'Yeni Resmî Yazı'} altBaslik={audit.title}
            footer={
                <ModalFooter
                    onCancel={onClose} onSubmit={kaydet} submitText="Kaydet" loading={bekliyor} disabled={eksik}
                    extraLeft={<Button variant="secondary" isLoading={pdf} disabled={eksik} leftIcon={<Download size={16} />} onClick={pdfIndir}>PDF İndir</Button>}
                />
            }
        >
            <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <CustomSelect className="sm:col-span-2" label="Yazı Türü" required value={form.type} options={Object.entries(YAZI_TURLERI).map(([value, label]) => ({ value, label }))} onChange={v => turDegistir(v as string)} />
                    <CustomSelect label="Durum" required value={form.status} options={['Taslak', 'Gönderildi'].map(v => ({ value: v, label: v }))} onChange={v => setForm({ ...form, status: v as string })} />
                </div>
                {form.status === 'Gönderildi' && <p className="text-xs text-slate-500">Gönderildi olarak kaydedilen yazı sonradan değiştirilemez ve silinemez.</p>}
                <FormInput label="Konu" required maxLength={500} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} />
                <FormTextarea label="Metin" required rows={16} maxLength={20000} value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} />
            </div>
        </Modal>
    );
}
