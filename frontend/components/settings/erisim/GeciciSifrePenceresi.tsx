import KopyalaDugmesi from '@/components/ui/KopyalaDugmesi';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';

/** Yerel hesabın geçici şifresi; kapatılınca bir daha gösterilemez. */
export default function GeciciSifrePenceresi({ kisi, sifre, onClose }: { kisi: string; sifre: string; onClose: () => void }) {
    return (
        <Modal isOpen onClose={onClose} size="sm" title="Geçici Şifre" altBaslik={kisi} footer={<ModalFooter hideCancel submitText="Kapat" onSubmit={onClose} />}>
            <div className="space-y-4 text-sm text-slate-600">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 py-3 pl-4 pr-3">
                    <span className="select-all text-lg font-semibold tracking-wide text-slate-900">{sifre}</span>
                    <KopyalaDugmesi yazili deger={sifre} ad="Geçici şifre" />
                </div>
                <p>Şifreyi kişinin kendisine iletin. 72 saat geçerlidir. Kişi ilk girişte kendi şifresini belirler.</p>
                <p>Bu pencere kapanınca şifre bir daha görüntülenemez.</p>
            </div>
        </Modal>
    );
}
