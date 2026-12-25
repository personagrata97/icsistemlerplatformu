import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { panoyaKopyala } from '@/lib/pano';

/** Yerel hesabın geçici şifresi; kapatılınca bir daha gösterilemez. */
export default function GeciciSifrePenceresi({ kisi, sifre, onClose }: { kisi: string; sifre: string; onClose: () => void }) {
    const [kopyalandi, setKopyalandi] = useState(false);
    return (
        <Modal isOpen onClose={onClose} size="sm" title="Geçici Şifre" altBaslik={kisi} footer={<ModalFooter hideCancel submitText="Kapat" onSubmit={onClose} />}>
            <div className="space-y-4 text-sm text-slate-600">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 py-3 pl-4 pr-3">
                    <span className="select-all text-lg font-semibold tracking-wide text-slate-900">{sifre}</span>
                    <Button size="sm" variant="secondary" leftIcon={kopyalandi ? <Check size={16} /> : <Copy size={16} />} onClick={async () => setKopyalandi(await panoyaKopyala(sifre))}>{kopyalandi ? 'Kopyalandı' : 'Kopyala'}</Button>
                </div>
                <p>Şifreyi kişinin kendisine iletin. 72 saat geçerlidir; ilk girişte kendi şifresini belirler.</p>
                <p>Bu pencere kapanınca şifre bir daha görüntülenemez.</p>
            </div>
        </Modal>
    );
}
