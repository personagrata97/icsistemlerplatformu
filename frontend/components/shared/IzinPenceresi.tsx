'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormField from '@/components/ui/FormField';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { Izin, IzinGirisi } from '@/lib/izin-api';
import { secimler, useSecenekler } from '@/lib/listeler-api';

interface IzinPenceresiProps {
    /** Düzenlenen izin; yeni kayıtta verilmez */
    izin?: Izin;
    /** İznin sahibi, yönetici başkası adına giriyorsa */
    kisi?: string;
    /** Kişi kendisi için istiyorsa talep, yönetici giriyorsa kayıttır */
    talep?: boolean;
    vekiller: { id: string; displayName: string; title?: string | null }[];
    kaydet: (izin: IzinGirisi) => Promise<unknown>;
    onKapat: () => void;
}

/** İzin girişinin tek penceresi: talep, yöneticinin kaydı ve düzenleme */
export default function IzinPenceresi({ izin, kisi, talep, vekiller, kaydet, onKapat }: IzinPenceresiProps) {
    const { showToast } = useToast();
    const [form, setForm] = useState<IzinGirisi>({
        type: izin?.type ?? '', startDate: izin?.startDate.slice(0, 10) ?? '', endDate: izin?.endDate.slice(0, 10) ?? '', proxyUserId: izin?.proxyUser?.id ?? '', description: izin?.description ?? '',
    });
    const turler = useSecenekler('IZIN_TURU');
    const [mesgul, setMesgul] = useState(false);
    const yaz = (alan: Partial<IzinGirisi>) => setForm(f => ({ ...f, ...alan }));

    const gonder = async () => {
        setMesgul(true);
        try {
            await kaydet({ ...form, proxyUserId: form.proxyUserId || undefined, description: form.description?.trim() || undefined });
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İzin kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={izin ? 'İzni Düzenle' : talep ? 'İzin Talebi' : 'Yeni İzin'} altBaslik={kisi}
            footer={<ModalFooter onCancel={onKapat} onSubmit={gonder} submitText={talep ? 'Gönder' : 'Kaydet'} loading={mesgul} disabled={!form.type || !form.startDate || !form.endDate} />}
        >
            <div className="space-y-4">
                <CustomSelect label="İzin Türü" required value={form.type} onChange={v => yaz({ type: String(v) })} options={secimler(turler, izin?.type)} placeholder="Tür seçin" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField label="Başlangıç Tarihi" required><DatePicker value={form.startDate} onChange={v => yaz({ startDate: v, ...(form.endDate && form.endDate < v && { endDate: v }) })} /></FormField>
                    <FormField label="Bitiş Tarihi" required><DatePicker value={form.endDate} onChange={v => yaz({ endDate: v })} /></FormField>
                </div>
                <CustomSelect
                    label="Vekil" value={form.proxyUserId ?? ''} onChange={v => yaz({ proxyUserId: String(v) })}
                    options={[{ value: '', label: 'Vekil yok' }, ...vekiller.map(k => ({ value: k.id, label: k.displayName, subtitle: k.title ?? undefined }))]}
                />
                <FormTextarea label="Açıklama" rows={3} value={form.description} onChange={e => yaz({ description: e.target.value })} />
            </div>
        </Modal>
    );
}
