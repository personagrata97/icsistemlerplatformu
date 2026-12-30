'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { PLAN_TURU, planApi, type PlanOzeti } from '@/lib/denetim-plani';

const buYil = new Date().getFullYear();
const YILLAR = Array.from({ length: 12 }, (_, i) => buYil - 1 + i).map(y => ({ value: String(y), label: String(y) }));

interface PlanPenceresiProps {
    isOpen: boolean;
    onClose: () => void;
    onKaydedildi: () => void;
    /** Verilirse açıklaması düzenlenir; dönem sonradan değişmez */
    plan?: PlanOzeti;
    /** Yeni planda önerilen yıl */
    yil?: number;
}

export default function PlanPenceresi({ isOpen, onClose, onKaydedildi, plan, yil = buYil + 1 }: PlanPenceresiProps) {
    const { showToast } = useToast();
    const router = useRouter();
    const [form, setForm] = useState({ kind: PLAN_TURU.YILLIK as string, startYear: String(yil), endYear: String(yil + 2), description: '' });
    const [bekliyor, setBekliyor] = useState(false);
    const yaz = (d: Partial<typeof form>) => setForm(f => ({ ...f, ...d }));
    const cokYillik = form.kind === PLAN_TURU.COK_YILLIK;

    useEffect(() => {
        if (isOpen) setForm({ kind: PLAN_TURU.YILLIK, startYear: String(yil), endYear: String(yil + 2), description: plan?.description ?? '' });
    }, [isOpen, plan, yil]);

    const kaydet = async () => {
        setBekliyor(true);
        try {
            if (plan) {
                await planApi.guncelle(plan.id, { description: form.description });
                showToast('Plan güncellendi.', 'success');
                onKaydedildi();
            } else {
                const { id } = await planApi.olustur({
                    kind: form.kind, startYear: Number(form.startYear), endYear: Number(cokYillik ? form.endYear : form.startYear), description: form.description,
                });
                showToast('Plan taslağı açıldı.', 'success');
                router.push(`/audit/plan/${id}`);
            }
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Plan kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen} onClose={onClose} size="md" isBusy={bekliyor}
            title={plan ? 'Planı Düzenle' : 'Yeni Plan'} altBaslik={plan ? `${plan.title} · Sürüm ${plan.versionNo}` : undefined}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText="Kaydet" loading={bekliyor} disabled={!plan && cokYillik && form.endYear <= form.startYear && 'Bitiş yılı başlangıç yılından sonra olmalı.'} />}
        >
            <div className="space-y-4">
                {!plan && (
                    <>
                        <CustomSelect
                            label="Plan Türü" required value={form.kind} onChange={v => yaz({ kind: v as string })}
                            options={[
                                { value: PLAN_TURU.YILLIK, label: 'Yıllık', subtitle: 'Yıl içinde yapılacak denetimler, tarihleri ve süreleri' },
                                { value: PLAN_TURU.COK_YILLIK, label: 'Çok Yıllık', subtitle: 'Hangi birimin hangi yıl denetleneceği' },
                            ]}
                        />
                        <div className={cokYillik ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
                            <CustomSelect label={cokYillik ? 'Başlangıç Yılı' : 'Yıl'} required value={form.startYear} onChange={v => yaz({ startYear: v as string })} options={YILLAR} />
                            {cokYillik && <CustomSelect label="Bitiş Yılı" required value={form.endYear} onChange={v => yaz({ endYear: v as string })} options={YILLAR.filter(y => y.value > form.startYear)} />}
                        </div>
                    </>
                )}
                <FormTextarea
                    label="Açıklama" rows={4} maxLength={4000} placeholder="Planın öncelikleri ve dayandığı risk değerlendirmesi"
                    value={form.description} onChange={e => yaz({ description: e.target.value })}
                />
            </div>
        </Modal>
    );
}
