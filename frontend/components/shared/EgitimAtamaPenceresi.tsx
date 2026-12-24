'use client';

import { useEffect, useRef, useState } from 'react';
import KisiSecimi from '@/components/shared/KisiSecimi';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { ekipApi, type EgitimAtamasi, type EkipEgitimi, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EGITIM_DURUMLARI } from '@/lib/ozluk-api';
import { takvimApi } from '@/lib/takvim-api';

/** Bir ya da birden çok kişiye eğitim atama */
export default function EgitimAtamaPenceresi({ modul, egitim, onKapat, onKaydedildi }: { modul: EkipModulu; egitim?: EkipEgitimi; onKapat: () => void; onKaydedildi: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const [form, setForm] = useState<EgitimAtamasi>({
        name: egitim?.name ?? '', provider: egitim?.provider ?? '', startDate: egitim?.startDate.slice(0, 10) ?? '', endDate: egitim?.endDate.slice(0, 10) ?? '', hours: String(egitim?.hours ?? ''),
        status: egitim?.status ?? 'Planlandı', katilimcilar: egitim?.katilimcilar.map(k => k.id) ?? [],
    });
    const [mesgul, setMesgul] = useState(false);
    const saatYazildi = useRef(!!egitim);
    const yaz = (alan: Partial<EgitimAtamasi>) => setForm(f => ({ ...f, ...alan }));

    // Süre elle yazılana kadar tarih aralığındaki iş günlerinden önerilir.
    useEffect(() => {
        if (saatYazildi.current || !form.startDate || !form.endDate || form.endDate < form.startDate) return;
        let acik = true;
        takvimApi.isGunu(form.startDate, form.endDate).then(gun => { if (acik && gun && !saatYazildi.current) yaz({ hours: String(gun * 8) }); }).catch(() => undefined);
        return () => { acik = false; };
    }, [form.startDate, form.endDate]);

    const kaydet = async () => {
        setMesgul(true);
        try {
            await ekipApi.egitimKaydet(modul, form, egitim?.id);
            showToast(egitim ? 'Eğitim kaydedildi.' : 'Eğitim atandı.', 'success');
            onKapat();
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Eğitim kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title={egitim ? 'Eğitimi Düzenle' : 'Eğitim Ata'}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} submitText={egitim ? 'Kaydet' : 'Ata'} loading={mesgul} disabled={!form.name.trim() || !form.startDate || !form.endDate || !Number(form.hours) || !form.katilimcilar.length} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2"><FormInput label="Eğitim Adı" required value={form.name} onChange={e => yaz({ name: e.target.value })} /></div>
                <div className="sm:col-span-2"><FormInput label="Eğitimi Veren Kurum" value={form.provider} onChange={e => yaz({ provider: e.target.value })} /></div>
                <DatePicker label="Başlangıç Tarihi" required value={form.startDate} onChange={v => yaz({ startDate: v, ...(form.endDate && form.endDate < v && { endDate: v }) })} />
                <DatePicker label="Bitiş Tarihi" required value={form.endDate} onChange={v => yaz({ endDate: v })} />
                <FormInput label="Süre (Saat)" required type="number" min={1} value={form.hours} onChange={e => { saatYazildi.current = true; yaz({ hours: e.target.value }); }} />
                <CustomSelect label="Durum" required value={form.status} onChange={v => yaz({ status: String(v) })} options={EGITIM_DURUMLARI.map(d => ({ value: d, label: d }))} />
                <div className="sm:col-span-2"><KisiSecimi modul={modul} label="Katılımcılar" required coklu value={form.katilimcilar} onChange={v => yaz({ katilimcilar: v as string[] })} placeholder="Katılımcı seçin" /></div>
            </div>
        </Modal>
    );
}
