'use client';

import React, { useState } from 'react';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import type { AksiyonDuzeltmesi } from '@/lib/aksiyon';
import { DEGISIKLIK_YOK, eksikler, yazin } from '@/lib/kapali';

interface AksiyonFormPenceresiProps {
    altBaslik?: string;
    /** Düzeltilen aksiyon; verilmezse yeni aksiyon eklenir */
    duzeltilen?: Omit<AksiyonDuzeltmesi, 'gerekce'>;
    sorumlu?: string;
    bekliyor: boolean;
    onClose: () => void;
    onKaydet: (aksiyon: AksiyonDuzeltmesi) => void;
}

/** Aksiyon ekleme ve düzeltme penceresi; bütün modüllerde ve Birim Portalı'nda aynıdır. Düzeltmede gerekçe istenir. */
export default function AksiyonFormPenceresi({ altBaslik, duzeltilen, sorumlu = '', bekliyor, onClose, onKaydet }: AksiyonFormPenceresiProps) {
    const [a, setA] = useState<AksiyonDuzeltmesi>({ tanim: '', termin: '', sorumlu, gerekce: '', ...duzeltilen });
    const degisti = !duzeltilen || a.tanim.trim() !== duzeltilen.tanim || a.termin !== duzeltilen.termin || (a.sorumlu ?? '').trim() !== (duzeltilen.sorumlu ?? '');
    const eksik = eksikler(yazin(a.tanim, 'Yapılacak işi'), !a.termin && 'Termin tarihini seçin.', yazin(a.sorumlu, 'Sorumluyu'), !degisti && DEGISIKLIK_YOK, !!duzeltilen && yazin(a.gerekce, 'Düzeltme gerekçesini', 10));
    return (
        <Modal
            isOpen onClose={onClose} title={duzeltilen ? 'Aksiyonu Düzelt' : 'Aksiyon Ekle'} altBaslik={altBaslik} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksik} onSubmit={() => onKaydet(a)} />}
        >
            <div className="space-y-4">
                <FormTextarea label="Yapılacak iş" required rows={3} maxLength={2000} value={a.tanim} onChange={e => setA({ ...a, tanim: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <DatePicker label="Termin Tarihi" required value={a.termin} onChange={termin => setA({ ...a, termin })} />
                    <FormInput label="Sorumlu" required placeholder="Ad soyad ya da görev" maxLength={200} value={a.sorumlu} onChange={e => setA({ ...a, sorumlu: e.target.value })} />
                </div>
                {duzeltilen && <FormTextarea label="Düzeltme Gerekçesi" required rows={3} maxLength={2000} helperText="En az 10 karakter. Gerekçe birime de bildirilir." value={a.gerekce} onChange={e => setA({ ...a, gerekce: e.target.value })} />}
            </div>
        </Modal>
    );
}
