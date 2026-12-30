'use client';

import React, { useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { KANIT_DOSYALARI, type KanitBilgisi } from '@/lib/kanit-api';

const TURLER = ['Belge', 'Ekran Görüntüsü', 'Sistem Çıktısı', 'Mülakat Notu', 'Fotoğraf', 'Video'].map(t => ({ value: t, label: t }));

/** Bulguya, aksiyona ve test adımına kanıt ekleme penceresi */
export default function KanitEkleModal({ altBaslik, onClose, yukle, onEklendi }: {
    altBaslik?: string; onClose: () => void; yukle: (dosya: File, bilgi: KanitBilgisi) => Promise<unknown>; onEklendi: () => void;
}) {
    const { showToast } = useToast();
    const [dosya, setDosya] = useState<File | null>(null);
    const [bilgi, setBilgi] = useState({ ad: '', kanitTuru: 'Belge', kaynagi: '', eldeEdilmeYontemi: '', aciklama: '' });
    const [bekliyor, setBekliyor] = useState(false);
    const alan = (ad: keyof typeof bilgi) => ({ value: bilgi[ad], onChange: (e: { target: { value: string } }) => setBilgi(b => ({ ...b, [ad]: e.target.value })) });

    const kaydet = async () => {
        if (!dosya) return;
        setBekliyor(true);
        try {
            await yukle(dosya, Object.fromEntries(Object.entries(bilgi).map(([k, v]) => [k, v.trim()])));
            showToast('Kanıt eklendi.', 'success');
            onEklendi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kanıt eklenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen size="md" isBusy={bekliyor} onClose={onClose} title="Kanıt Ekle" altBaslik={altBaslik}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText="Kaydet" loading={bekliyor} disabled={!dosya && 'Dosya seçin.'} />}
        >
            <div className="space-y-4">
                <FileUpload
                    label="Dosya" required description="PDF, Word, Excel, görsel, metin, e-posta ya da ZIP, en fazla 25 MB"
                    accept={KANIT_DOSYALARI} maxSizeMB={25} multiple={false} onFileSelect={d => setDosya(d?.[0] || null)}
                />
                <FormInput label="Kanıt Adı" helperText="Boş bırakılırsa dosya adı kullanılır" maxLength={200} {...alan('ad')} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect label="Kanıt Türü" value={bilgi.kanitTuru} onChange={v => setBilgi(b => ({ ...b, kanitTuru: v as string }))} options={TURLER} />
                    <FormInput label="Kaynağı" placeholder="Belgeyi veren birim ya da kişi" maxLength={300} {...alan('kaynagi')} />
                </div>
                <FormInput label="Elde Edilme Yöntemi" placeholder="Yerinde inceleme, sistem sorgusu" maxLength={300} {...alan('eldeEdilmeYontemi')} />
                <FormTextarea label="Açıklama" rows={3} maxLength={2000} {...alan('aciklama')} />
            </div>
        </Modal>
    );
}
