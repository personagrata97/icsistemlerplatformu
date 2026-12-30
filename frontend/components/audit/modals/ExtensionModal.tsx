import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { formatDate } from '@/lib/format-utils';
import { KANIT_DOSYALARI } from '@/lib/kanit-api';
import { eksikler, yazin } from '@/lib/kapali';

export interface SureUzatmaTalebi {
    yeniTarih: string;
    gerekce: string;
    /** İlkinden sonraki uzatmada onaylayan üst yönetici ve onay belgesi */
    ustOnaylayan?: string;
    belge?: File;
}

interface ExtensionModalProps {
    onClose: () => void;
    /** Başarılıysa pencereyi çağıran kapatır */
    onConfirm: (talep: SureUzatmaTalebi) => void | Promise<void>;
    termin?: string | null;
    terminAdi?: string;
    /** Daha önce bir uzatma onaylandıysa üst yöneticinin onayı istenir */
    ikinciUzatma?: boolean;
    bekliyor: boolean;
}

const EN_AZ = 20;

/** Süre uzatma talebi; bulgu, denetim ve birim portalı aynı pencereyi kullanır. */
export default function ExtensionModal({ onClose, onConfirm, termin, terminAdi = 'Mevcut termin', ikinciUzatma = false, bekliyor }: ExtensionModalProps) {
    const [yeniTarih, setYeniTarih] = useState('');
    const [gerekce, setGerekce] = useState('');
    const [ustOnaylayan, setUstOnaylayan] = useState('');
    const [belge, setBelge] = useState<File>();
    return (
        <Modal
            isOpen onClose={onClose} title="Süre Uzatma Talebi" size="md" isBusy={bekliyor}
            footer={
                <ModalFooter
                    onCancel={onClose} submitText="Talebi Gönder" loading={bekliyor}
                    disabled={eksikler(!yeniTarih && 'İstediğiniz yeni tarihi seçin.', yazin(gerekce, 'Gerekçeyi', EN_AZ), ikinciUzatma && yazin(ustOnaylayan, 'Onaylayan üst yöneticinin adını'), ikinciUzatma && !belge && 'Onay belgesini yükleyin.')}
                    onSubmit={() => onConfirm({ yeniTarih, gerekce: gerekce.trim(), ...(ikinciUzatma && { ustOnaylayan: ustOnaylayan.trim(), belge }) })}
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
                {ikinciUzatma && (
                    <>
                        <p className="text-sm text-slate-600">Süre daha önce uzatıldı. Yeniden uzatmak için birimin bağlı olduğu üst yöneticinin (Genel Müdür Yardımcısı, Direktör gibi) onayı gerekir.</p>
                        <FormInput label="Onaylayan üst yöneticinin adı" required maxLength={200} value={ustOnaylayan} onChange={e => setUstOnaylayan(e.target.value)} />
                        <FileUpload label="Onay belgesi" required description="Onay yazısını ya da e-postasını yükleyin" accept={KANIT_DOSYALARI} multiple={false} maxSizeMB={25} onFileSelect={d => setBelge(d?.[0])} />
                    </>
                )}
            </div>
        </Modal>
    );
}
