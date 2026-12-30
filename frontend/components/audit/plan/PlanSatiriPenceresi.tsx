'use client';

import React, { useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { PLAN_TURU, planApi, type PlanDetayi, type PlanSatiri } from '@/lib/denetim-plani';
import { yazin } from '@/lib/kapali';

/** Plandaki denetimin türü, tarihi, süresi ve gerekçesi */
export default function PlanSatiriPenceresi({ plan, satir, onClose, onKaydedildi }: { plan: PlanDetayi; satir: PlanSatiri; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const turler = useSecenekler('DENETIM_TURU');
    const cokYillik = plan.kind === PLAN_TURU.COK_YILLIK;
    const [form, setForm] = useState({
        title: satir.title, auditType: satir.auditType, year: String(satir.year), startDate: satir.startDate?.slice(0, 10) ?? '', endDate: satir.endDate?.slice(0, 10) ?? '',
        plannedDays: satir.plannedDays ? String(satir.plannedDays) : '', rationale: satir.rationale ?? '',
    });
    const [bekliyor, setBekliyor] = useState(false);
    const yaz = (d: Partial<typeof form>) => setForm(f => ({ ...f, ...d }));

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await planApi.satirGuncelle(plan.id, satir.id, {
                ...form, year: Number(form.year), startDate: form.startDate || null, endDate: form.endDate || null, plannedDays: Number(form.plannedDays) || 0,
            });
            showToast('Plandaki denetim güncellendi.', 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetim güncellenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Plandaki Denetimi Düzenle" altBaslik={satir.unitName} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText="Kaydet" loading={bekliyor} disabled={yazin(form.title, 'Denetim başlığını')} />}
        >
            <div className="space-y-4">
                <FormInput label="Denetim Başlığı" required maxLength={300} value={form.title} onChange={e => yaz({ title: e.target.value })} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CustomSelect label="Denetim Türü" required value={form.auditType} onChange={v => yaz({ auditType: v as string })} options={secimler(turler, satir.auditType)} />
                    <FormInput
                        label="Planlanan Gün" required type="number" min={0} max={5000} value={form.plannedDays} onChange={e => yaz({ plannedDays: e.target.value })}
                        helperText="Ekipteki herkesin çalışacağı iş günlerinin toplamı"
                    />
                    {cokYillik ? (
                        <CustomSelect
                            label="Denetim Yılı" required value={form.year} onChange={v => yaz({ year: v as string })}
                            options={Array.from({ length: plan.endYear - plan.startYear + 1 }, (_, i) => String(plan.startYear + i)).map(y => ({ value: y, label: y }))}
                        />
                    ) : (
                        <>
                            <DatePicker label="Planlanan Başlangıç" required value={form.startDate} onChange={v => yaz({ startDate: v })} />
                            <DatePicker label="Planlanan Bitiş" required value={form.endDate} onChange={v => yaz({ endDate: v })} />
                        </>
                    )}
                </div>
                <FormTextarea label="Plana Alma Gerekçesi" rows={3} maxLength={2000} value={form.rationale} onChange={e => yaz({ rationale: e.target.value })} />
            </div>
        </Modal>
    );
}
