'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { belgeIndir, type BelgeBicimi } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { yazin } from '@/lib/kapali';

/** Özgeçmiş kişisel bilgi içerir; hangi amaçla alındığı işlem kaydına yazılır. */
export default function OzgecmisPenceresi({ kisi, kisiAdi, onKapat }: { kisi: string; kisiAdi: string; onKapat: () => void }) {
    const { showToast } = useToast();
    const [amac, setAmac] = useState('');
    const [mesgul, setMesgul] = useState<BelgeBicimi | null>(null);
    const indir = async (bicim: BelgeBicimi) => {
        setMesgul(bicim);
        try {
            await belgeIndir.ozgecmis(kisi, amac.trim(), bicim);
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Özgeçmiş indirilemedi.'), 'error');
            setMesgul(null);
        }
    };
    const eksik = yazin(amac, 'Özgeçmişi ne için aldığınızı', 3);
    return (
        <Modal
            isOpen onClose={onKapat} isBusy={!!mesgul} size="md" title="Özgeçmiş İndir" altBaslik={kisiAdi}
            footer={(
                <ModalFooter onCancel={onKapat} submitText="PDF İndir" onSubmit={() => indir('pdf')} loading={mesgul === 'pdf'} bekle={!!mesgul} disabled={eksik}>
                    <Button variant="secondary" isLoading={mesgul === 'docx'} bekle={!!mesgul} disabled={eksik} onClick={() => indir('docx')}>Word İndir</Button>
                </ModalFooter>
            )}
        >
            <FormInput label="Amaç" required maxLength={300} value={amac} onChange={e => setAmac(e.target.value)} helperText="İşlem kaydına yazılır" />
        </Modal>
    );
}
