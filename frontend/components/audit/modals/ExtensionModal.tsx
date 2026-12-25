import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import Checkbox from '@/components/ui/Checkbox';
import { formatDate } from '@/lib/format-utils';

export interface SureUzatmaTalebi {
    yeniTarih: string;
    gerekce: string;
    gmyOnayi: boolean;
}

interface ExtensionModalProps {
    onClose: () => void;
    /** Başarılıysa pencereyi çağıran kapatır */
    onConfirm: (talep: SureUzatmaTalebi) => void | Promise<void>;
    termin?: string | null;
    terminAdi?: string;
    /** Daha önce bir uzatma onaylandıysa Genel Müdür Yardımcısı onayı beyan edilir */
    ikinciUzatma?: boolean;
    bekliyor: boolean;
}

const EN_AZ = 20;

/** Süre uzatma talebi; bulgu, denetim ve birim portalı aynı pencereyi kullanır. */
export default function ExtensionModal({ onClose, onConfirm, termin, terminAdi = 'Mevcut termin', ikinciUzatma = false, bekliyor }: ExtensionModalProps) {
    const [yeniTarih, setYeniTarih] = useState('');
    const [gerekce, setGerekce] = useState('');
    const [gmyOnayi, setGmyOnayi] = useState(false);
    return (
        <Modal
            isOpen onClose={onClose} title="Süre Uzatma Talebi" size="md" isBusy={bekliyor}
            footer={
                <ModalFooter
                    onCancel={onClose} submitText="Talebi Gönder" loading={bekliyor}
                    disabled={!yeniTarih || gerekce.trim().length < EN_AZ || (ikinciUzatma && !gmyOnayi)}
                    onSubmit={() => onConfirm({ yeniTarih, gerekce: gerekce.trim(), gmyOnayi })}
                />
            }
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">{terminAdi}: <b>{formatDate(termin ?? undefined)}</b></p>
                <DatePicker label="İstenen yeni tarih" required value={yeniTarih} onChange={setYeniTarih} />
                <FormTextarea
                    label="Gerekçe" helperText={`En az ${EN_AZ} karakter`} required rows={4} maxLength={2000}
                    value={gerekce} onChange={e => setGerekce(e.target.value)}
                />
                {ikinciUzatma && <Checkbox checked={gmyOnayi} onChange={setGmyOnayi} label="Genel Müdür Yardımcısı onayı alındı" />}
            </div>
        </Modal>
    );
}
