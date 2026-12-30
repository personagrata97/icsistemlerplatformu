'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { EksiklikBilgisi } from '@/lib/kontrol';
import { eksikler, yazin } from '@/lib/kapali';

/** Yürürlükteki kontrollerden seçim */
export function KontrolSecimi({ value, onChange }: { value: string; onChange: (id: string) => void }) {
    const { showToast } = useToast();
    const [kontroller, setKontroller] = useState<{ value: string; label: string; subtitle: string }[] | null>(null);
    useEffect(() => {
        kontrolApi.yururluktekiler().then(l => setKontroller(l.map(k => ({ value: k.id, label: `${k.code} ${k.title}`, subtitle: k.department })))).catch(e => showToast(getUserErrorMessage(e, 'Kontroller okunamadı.'), 'error'));
    }, [showToast]);
    return <CustomSelect label="Kontrol" required showSearch placeholder={kontroller ? 'Kontrol seçin' : 'Kontroller yükleniyor...'} bekle={!kontroller} value={value} onChange={v => onChange(String(v))} options={kontroller ?? []} />;
}

interface EksiklikFormPenceresiProps {
    altBaslik?: string;
    ilk?: Partial<EksiklikBilgisi>;
    /** Kontrol bir testten ya da değerlendirmeden geliyorsa verilir; yoksa pencerede seçilir */
    controlId?: string;
    duzenleme?: boolean;
    bekliyor: boolean;
    onClose: () => void;
    onKaydet: (e: EksiklikBilgisi, controlId: string) => void;
}

/** Kontrol eksikliği açma ve düzenleme penceresi */
export default function EksiklikFormPenceresi({ altBaslik, ilk, controlId, duzenleme = false, bekliyor, onClose, onKaydet }: EksiklikFormPenceresiProps) {
    const [e, setE] = useState<EksiklikBilgisi>({ title: '', description: '', severity: '', rootCause: '', recommendation: '', ...ilk });
    const [kontrol, setKontrol] = useState(controlId ?? '');
    const alan = (ad: keyof EksiklikBilgisi) => ({ value: e[ad] ?? '', onChange: (x: { target: { value: string } }) => setE(o => ({ ...o, [ad]: x.target.value })) });
    const secilecek = !duzenleme && !controlId;
    return (
        <Modal
            isOpen onClose={onClose} title={duzenleme ? 'Eksikliği Düzenle' : 'Yeni Eksiklik'} altBaslik={altBaslik} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksikler(secilecek && !kontrol && 'Kontrol seçin.', yazin(e.title, 'Başlığı'), !e.severity && 'Risk seviyesini seçin.', yazin(e.description, 'Tespiti'))} onSubmit={() => onKaydet(e, kontrol)} />}
        >
            <div className="space-y-4">
                {secilecek && <KontrolSecimi value={kontrol} onChange={setKontrol} />}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4">
                    <FormInput label="Başlık" required maxLength={250} {...alan('title')} />
                    <CustomSelect label="Risk Seviyesi" required placeholder="Seçin" value={e.severity} onChange={v => setE(o => ({ ...o, severity: String(v) }))} options={secenekler(RISK_DUZEYLERI)} />
                </div>
                <FormTextarea label="Tespit" required rows={5} maxLength={10000} {...alan('description')} />
                <FormTextarea label="Kök Neden" rows={3} maxLength={10000} {...alan('rootCause')} />
                <FormTextarea label="Öneri" rows={3} maxLength={10000} {...alan('recommendation')} />
            </div>
        </Modal>
    );
}
