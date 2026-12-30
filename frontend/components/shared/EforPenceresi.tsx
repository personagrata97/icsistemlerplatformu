'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormField from '@/components/ui/FormField';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { gunu } from '@/lib/alanlar';
import { ozelligi, secimler, useSecenekler } from '@/lib/listeler-api';
import { CALISMA_LISTESI, eforApi, type Efor, type EforDenetimi, type EforModulu } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler } from '@/lib/kapali';

interface EforPenceresiProps {
    modul: EforModulu;
    /** Düzenlenen kayıt; yeni kayıtta verilmez */
    efor?: Efor;
    denetimler: EforDenetimi[];
    /** Denetimin kendi ekranından açıldığında denetim seçili gelir ve değişmez */
    denetim?: EforDenetimi;
    onKapat: () => void;
    onDegisti: () => void;
}

/** Efor yazma ve düzeltme penceresi. Tarih aralığı seçilirse her iş gününe aynı kayıt açılır. */
export default function EforPenceresi({ modul, efor, denetimler, denetim, onKapat, onDegisti }: EforPenceresiProps) {
    const { showToast } = useToast();
    const bugun = gunu(new Date());
    const [form, setForm] = useState({
        date: efor?.date ?? bugun, endDate: '', hours: String(efor?.hours ?? 8), activityType: efor?.activityType ?? '', auditId: efor?.audit?.id ?? denetim?.id ?? '', description: efor?.description ?? '',
    });
    const [mesgul, setMesgul] = useState(false);
    const yaz = (alan: Partial<typeof form>) => setForm(f => ({ ...f, ...alan }));
    const saat = Number(form.hours);
    const turler = useSecenekler(CALISMA_LISTESI[modul]);
    const gorevDisi = ozelligi(turler, form.activityType) === 'GOREV_DISI';
    const secenekler = denetim ? [denetim] : efor?.audit && !denetimler.some(d => d.id === efor.audit!.id) ? [efor.audit, ...denetimler] : denetimler;

    const kaydet = async () => {
        setMesgul(true);
        const govde = { date: form.date, hours: saat, activityType: form.activityType, auditId: (!gorevDisi && form.auditId) || undefined, description: form.description.trim() || undefined };
        try {
            if (efor) await eforApi.duzenle(modul, efor.id, govde);
            else {
                const { adet } = await eforApi.ekle(modul, { ...govde, endDate: form.endDate || undefined });
                if (adet > 1) showToast(`${adet} iş günü için efor yazıldı.`, 'success');
            }
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Efor kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={efor ? 'Eforu Düzenle' : 'Yeni Efor'} altBaslik={denetim?.title}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} loading={mesgul} disabled={eksikler(!form.activityType && 'Çalışma türünü seçin.', !form.date && 'Tarih seçin.', !(saat > 0 && saat <= 24) && 'Süreyi saat olarak yazın (en çok 24).')} />}
        >
            <div className="space-y-4">
                {efor?.managerNote && <Alert variant="warning" title="Yönetici notu" description={efor.managerNote} />}
                <CustomSelect
                    label="Çalışma Türü" required value={form.activityType} onChange={v => yaz({ activityType: String(v) })} placeholder="Tür seçin"
                    options={secimler(turler.filter(t => !denetim || t.ozellik !== 'GOREV_DISI'), efor?.activityType)}
                />
                {modul === 'audit' && !denetim && (
                    <CustomSelect
                        label="Denetim" value={gorevDisi ? '' : form.auditId} onChange={v => yaz({ auditId: String(v) })} disabled={gorevDisi && 'Bu çalışma türü bir denetime bağlanmaz.'}
                        options={[{ value: '', label: 'Denetime bağlı değil' }, ...secenekler.map(d => ({ value: d.id, label: d.title, subtitle: d.auditCode ?? undefined }))]}
                    />
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FormField label={efor ? 'Tarih' : 'Başlangıç Tarihi'} required><DatePicker value={form.date} onChange={v => yaz({ date: v, ...(form.endDate && form.endDate < v && { endDate: v }) })} /></FormField>
                    {!efor && <FormField label="Bitiş Tarihi" tooltip="Seçerseniz aradaki her iş gününe aynı süre yazılır. Tatil ve onaylı izin günlerine yazılmaz."><DatePicker value={form.endDate} onChange={v => yaz({ endDate: v })} /></FormField>}
                    <FormInput label={efor ? 'Süre (Saat)' : 'Günlük Süre (Saat)'} required type="number" min={0.25} max={24} step={0.25} value={form.hours} onChange={e => yaz({ hours: e.target.value })} />
                </div>
                <FormTextarea label="Yapılan İş" rows={3} value={form.description} onChange={e => yaz({ description: e.target.value })} />
            </div>
        </Modal>
    );
}
