'use client';

import React, { useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { programApi, type AdimGirdisi, type CalismaProgrami, type ProgramAdimi } from '@/lib/calisma-programi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { yazin } from '@/lib/kapali';

export type Gorevli = { value: string; label: string; subtitle?: string };

interface PencereProps { gorevliler: Gorevli[]; onClose: () => void; onKaydedildi: () => void }

/** Pencerenin kaydetme işini yürütür: bekleme, bildirim, kapanış */
function useKaydet({ onClose, onKaydedildi }: PencereProps) {
    const { showToast } = useToast();
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async (is: () => Promise<unknown>, basarili: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(basarili, 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    return { bekliyor, kaydet };
}

/** Çalışma programı başlığı ekleme ve düzenleme */
export function ProgramModal({ auditId, program, ...p }: PencereProps & { auditId: string; program: CalismaProgrami | null }) {
    const { bekliyor, kaydet } = useKaydet(p);
    const [form, setForm] = useState({
        baslik: program?.baslik ?? '', aciklama: program?.aciklama ?? '', sorumluId: program?.sorumluId ?? '', planlananGun: program?.planlananGun ? String(program.planlananGun) : '',
    });
    const gonder = () => {
        const veri = { baslik: form.baslik.trim(), aciklama: form.aciklama.trim() || null, sorumluId: form.sorumluId || null, planlananGun: Number(form.planlananGun) || 0 };
        return kaydet(() => (program ? programApi.guncelle(program.id, veri) : programApi.olustur(auditId, veri)), program ? 'Program güncellendi.' : 'Program eklendi.');
    };
    return (
        <Modal
            isOpen size="md" isBusy={bekliyor} onClose={p.onClose} title={program ? 'Programı Düzenle' : 'Yeni Program'} altBaslik={program?.baslik}
            footer={<ModalFooter onCancel={p.onClose} submitText="Kaydet" loading={bekliyor} disabled={yazin(form.baslik, 'Program başlığını')} onSubmit={gonder} />}
        >
            <div className="space-y-4">
                <FormInput label="Program Başlığı" required maxLength={300} placeholder="Tahsisat ve teslimat işlemleri" value={form.baslik} onChange={e => setForm({ ...form, baslik: e.target.value })} />
                <FormTextarea label="Amaç ve Kapsam" rows={3} maxLength={10000} value={form.aciklama} onChange={e => setForm({ ...form, aciklama: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect label="Sorumlu" value={form.sorumluId} onChange={v => setForm({ ...form, sorumluId: v as string })} options={p.gorevliler} placeholder="Ekipten seçin" />
                    <FormInput label="Planlanan Gün" type="number" min={0} max={1000} value={form.planlananGun} onChange={e => setForm({ ...form, planlananGun: e.target.value })} />
                </div>
            </div>
        </Modal>
    );
}

/** Test adımı ekleme ve düzenleme. Kontrol testleri kontrol listesinden eklenir; burada yalnızca adım düzenlenir. */
export function AdimModal({ program, adim, ...p }: PencereProps & { program: CalismaProgrami; adim: ProgramAdimi | null }) {
    const { bekliyor, kaydet } = useKaydet(p);
    const [form, setForm] = useState({
        title: adim?.title ?? '', procedure: adim?.procedure ?? '', expectedEvidence: adim?.expectedEvidence ?? '', assigneeId: adim ? adim.assigneeId ?? '' : program.sorumluId ?? '',
    });
    const gonder = () => {
        const veri: AdimGirdisi = {
            title: form.title.trim(), procedure: form.procedure.trim() || null, expectedEvidence: form.expectedEvidence.trim() || null, assigneeId: form.assigneeId || null,
        };
        return kaydet(() => (adim ? programApi.adimGuncelle(adim.id, veri) : programApi.adimEkle(program.id, [veri])), adim ? 'Test adımı güncellendi.' : 'Test adımı eklendi.');
    };
    return (
        <Modal
            isOpen size="lg" isBusy={bekliyor} onClose={p.onClose} title={adim ? 'Test Adımını Düzenle' : 'Yeni Test Adımı'} altBaslik={program.baslik}
            footer={<ModalFooter onCancel={p.onClose} submitText="Kaydet" loading={bekliyor} disabled={yazin(form.title, 'Test adımını')} onSubmit={gonder} />}
        >
            <div className="space-y-4">
                <FormInput label="Test Adımı" required maxLength={500} placeholder="Teslimat komitesi kararlarının onay limitleriyle uyumu" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                <FormTextarea
                    label="Yapılacak Çalışma" rows={4} maxLength={10000} placeholder="Örneklemdeki dosyaların komite kararı, onaylayan ve tutar yönünden karşılaştırılması"
                    value={form.procedure} onChange={e => setForm({ ...form, procedure: e.target.value })}
                />
                <FormInput label="Beklenen Kanıt" maxLength={1000} placeholder="Komite kararları, sözleşme örnekleri" value={form.expectedEvidence} onChange={e => setForm({ ...form, expectedEvidence: e.target.value })} />
                <CustomSelect label="Sorumlu" value={form.assigneeId} onChange={v => setForm({ ...form, assigneeId: v as string })} options={p.gorevliler} placeholder="Ekipten seçin" />
            </div>
        </Modal>
    );
}
