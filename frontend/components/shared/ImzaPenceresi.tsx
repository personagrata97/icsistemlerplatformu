'use client';

import { useState } from 'react';
import { FileText } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { imzaApi, type BelgeImzasi } from '@/lib/imza-api';
import ImzaListesi from './ImzaListesi';

/** Belgenin imza durumu; sıra oturum sahibindeyse şifresiyle imzaladığı pencere */
export default function ImzaPenceresi({ belge, onAc, onKapat, onDegisti }: { belge: BelgeImzasi; /** Belgeyi okumak için indirir */ onAc: () => Promise<unknown>; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [sifre, setSifre] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const [iniyor, setIniyor] = useState(false);

    const imzala = async () => {
        if (!sifre || mesgul) return;
        setMesgul(true);
        try {
            await imzaApi.imzala(belge.id, sifre);
            showToast('Belge imzalandı.', 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Belge imzalanamadı.'), 'error');
            setSifre('');
            setMesgul(false);
        }
    };
    const ac = async () => {
        setIniyor(true);
        try { await onAc(); } catch (e) { showToast(getUserErrorMessage(e, 'Belge indirilemedi.'), 'error'); } finally { setIniyor(false); }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={belge.imzalayabilir ? 'Belgeyi İmzala' : 'İmza Durumu'} altBaslik={belge.ad}
            footer={<ModalFooter
                onCancel={onKapat} loading={mesgul} disabled={!sifre} {...(belge.imzalayabilir && { submitText: 'İmzala', onSubmit: imzala })}
                extraLeft={<Button variant="secondary" leftIcon={<FileText size={16} />} isLoading={iniyor} onClick={ac}>Belgeyi İndir</Button>}
            />}
        >
            <div className="space-y-5">
                <ImzaListesi belge={belge} onDegisti={() => { onDegisti(); onKapat(); }} />
                {belge.imzalayabilir && (
                    <form onSubmit={e => { e.preventDefault(); imzala(); }}>
                        <FormInput label="Şifreniz" type="password" autoComplete="current-password" required value={sifre} onChange={e => setSifre(e.target.value)} helperText="Sisteme girerken kullandığınız şifre" />
                    </form>
                )}
            </div>
        </Modal>
    );
}
