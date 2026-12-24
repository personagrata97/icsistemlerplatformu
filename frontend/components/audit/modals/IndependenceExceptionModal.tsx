'use client';

import React, { useState } from 'react';
import Checkbox from '@/components/ui/Checkbox';
import FieldLabel from '@/components/ui/FieldLabel';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';

const NEDENLER = {
    hasFinancialLink: 'Denetlenen birim ya da kişilerle mali veya ticari ilişkim var.',
    hasFamilyLink: 'Denetlenen birimde akrabam ya da yakınım çalışıyor.',
    hasPreviousRole: 'Denetlenen birimde yakın zamanda görev aldım.',
    hasOtherIssue: 'Tarafsızlığımı etkileyebilecek başka bir durum var.',
};
type Neden = keyof typeof NEDENLER;
export type CatismaBildirimi = Partial<Record<Neden, boolean>> & { conflictDetails: string };

interface IndependenceExceptionModalProps {
    bekliyor: boolean;
    /** Bildirim gönderilince ne olacağı */
    sonuc?: string;
    onClose: () => void;
    onSubmit: (bildirim: CatismaBildirimi) => void;
}

export default function IndependenceExceptionModal({ bekliyor, sonuc = 'Gönderdiğiniz anda denetim size kapanır; inceleme olumlu sonuçlanırsa yeniden açılır.', onClose, onSubmit }: IndependenceExceptionModalProps) {
    const [secilen, setSecilen] = useState<Partial<Record<Neden, boolean>>>({});
    const [aciklama, setAciklama] = useState('');
    return (
        <Modal
            isOpen onClose={onClose} title="Çıkar Çatışması Bildirimi" size="md" isBusy={bekliyor}
            footer={(
                <ModalFooter
                    onCancel={onClose} submitText="Gönder" loading={bekliyor}
                    disabled={!Object.values(secilen).some(Boolean) || !aciklama.trim()}
                    onSubmit={() => onSubmit({ ...secilen, conflictDetails: aciklama.trim() })}
                />
            )}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Bildiriminizi müdür inceler. {sonuc}</p>
                <div className="space-y-2.5">
                    <FieldLabel label="Neden" required />
                    {(Object.keys(NEDENLER) as Neden[]).map(n => (
                        <Checkbox key={n} id={n} checked={!!secilen[n]} onChange={v => setSecilen(s => ({ ...s, [n]: v }))} label={NEDENLER[n]} />
                    ))}
                </div>
                <FormTextarea label="Açıklama" required rows={4} maxLength={4000} value={aciklama} onChange={e => setAciklama(e.target.value)} />
            </div>
        </Modal>
    );
}
