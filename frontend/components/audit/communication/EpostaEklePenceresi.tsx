'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import { FileUpload } from '@/components/ui/FileUpload';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { epostaApi } from '@/lib/yazisma-api';

/** Outlook'tan kaydedilen e-postalar denetime eklenir. Biri okunamazsa ötekiler yine eklenir. */
export default function EpostaEklePenceresi({ denetim, onClose, onEklendi }: { denetim: { id: string; title: string }; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [dosyalar, setDosyalar] = useState<File[]>([]);
    const [eklenmeyen, setEklenmeyen] = useState<string[]>([]);
    const [bekliyor, setBekliyor] = useState(false);

    const ekle = async () => {
        setBekliyor(true);
        const hatalar: string[] = [];
        for (const d of dosyalar) {
            try { await epostaApi.ekle(denetim.id, d); } catch (h) { hatalar.push(`${d.name}: ${getUserErrorMessage(h, 'E-posta eklenemedi.')}`); }
        }
        const eklenen = dosyalar.length - hatalar.length;
        setBekliyor(false);
        if (eklenen) { showToast(eklenen === 1 ? 'E-posta eklendi.' : `${eklenen} e-posta eklendi.`, 'success'); onEklendi(); }
        if (!hatalar.length) return onClose();
        setEklenmeyen(hatalar);
        setDosyalar([]);
    };

    return (
        <Modal
            isOpen size="md" isBusy={bekliyor} onClose={onClose} title="E-posta Ekle" altBaslik={denetim.title}
            footer={<ModalFooter onCancel={onClose} cancelText={eklenmeyen.length ? 'Kapat' : undefined} onSubmit={ekle} submitText="Ekle" loading={bekliyor} disabled={!dosyalar.length && 'E-posta dosyasını seçin.'} />}
        >
            <div className="space-y-4">
                {eklenmeyen.length > 0 && <Alert variant="error" title={eklenmeyen.length === 1 ? 'Bir e-posta eklenmedi.' : `${eklenmeyen.length} e-posta eklenmedi.`} description={<ul className="list-disc space-y-1 pl-4">{eklenmeyen.map(e => <li key={e}>{e}</li>)}</ul>} />}
                <FileUpload key={eklenmeyen.join()} label="E-posta Dosyaları" required description="Outlook’tan kaydettiğiniz .msg ya da .eml dosyalarını bırakın" accept=".msg,.eml" maxSizeMB={25} onFileSelect={d => setDosyalar(Array.from(d ?? []))} />
                <p className="text-xs text-slate-500">E-postayı ve eklerini denetim ekibi görür. İhbar içeren e-postayı buraya değil, Etik Bildirimler ekranından kaydedin.</p>
            </div>
        </Modal>
    );
}
