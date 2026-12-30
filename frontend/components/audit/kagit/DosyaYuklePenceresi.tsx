'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EK_TURLERI, IMZALI_RAPOR, KAGIT_DOSYALARI, ekTuruAdi, kagitApi } from '@/lib/kagit-api';

type Tur = 'kagit' | 'ek' | 'imzali';
const BASLIK: Record<Tur, string> = { kagit: 'Çalışma Kâğıdı Yükle', ek: 'Rapor Eki Yükle', imzali: 'İmzalı Rapor Yükle' };

/** Denetime dosya ekleme penceresi: çalışma kâğıdı, rapor eki ve imzalı rapor */
export default function DosyaYuklePenceresi({ denetimId, tur, onClose, onYuklendi }: { denetimId: string; tur: Tur; onClose: () => void; onYuklendi: (id: string) => void }) {
    const { showToast } = useToast();
    const [dosya, setDosya] = useState<File | null>(null);
    const [baslik, setBaslik] = useState('');
    const [aciklama, setAciklama] = useState('');
    const [ekTuru, setEkTuru] = useState(EK_TURLERI[0]);
    const [bekliyor, setBekliyor] = useState(false);

    const sec = (d: File | null) => {
        setDosya(d);
        if (d && !baslik.trim()) setBaslik(d.name.replace(/\.[^.]+$/, ''));
    };
    const yukle = async () => {
        if (!dosya) return;
        setBekliyor(true);
        try {
            const { id } = await kagitApi.ekle(denetimId, dosya, tur === 'imzali' ? { ekTuru: IMZALI_RAPOR } : { baslik, aciklama, ekTuru: tur === 'ek' ? ekTuru : undefined });
            showToast('Dosya yüklendi.', 'success');
            onYuklendi(id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Dosya yüklenemedi.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} title={BASLIK[tur]} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Yükle" loading={bekliyor} disabled={!dosya && 'Dosya seçin.'} onSubmit={yukle} />}>
            <div className="space-y-5">
                <FileUpload label={tur === 'imzali' ? 'İmzalı Rapor (PDF)' : 'Dosya'} required multiple={false} maxSizeMB={50} accept={tur === 'imzali' ? '.pdf' : KAGIT_DOSYALARI} onFileSelect={d => sec(d?.[0] ?? null)} />
                {tur !== 'imzali' && (
                    <>
                        {tur === 'ek' && <CustomSelect label="Türü" value={ekTuru} onChange={v => setEkTuru(v as string)} options={EK_TURLERI.map(t => ({ value: t, label: ekTuruAdi(t) }))} />}
                        <FormInput label="Başlık" maxLength={300} value={baslik} onChange={e => setBaslik(e.target.value)} />
                        <FormTextarea label="Açıklama" rows={3} maxLength={1000} value={aciklama} onChange={e => setAciklama(e.target.value)} />
                    </>
                )}
            </div>
        </Modal>
    );
}
