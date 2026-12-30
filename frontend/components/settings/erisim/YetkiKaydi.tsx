import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { rolApi, type RolDetayi, type RolYetkisi, type YetkiEtkisi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import DegisiklikOnayi, { GEREKCE_EN_AZ, onayDugmesi } from './DegisiklikOnayi';
import YetkiFarki, { CakismaUyarisi } from './YetkiFarki';
import { yazin } from '@/lib/kapali';

/** Rolün yetki değişikliği kaydedilmeden önceki özet */
export default function YetkiKaydi({ rol, yetkiler, onClose, onDegisti }: { rol: RolDetayi; yetkiler: RolYetkisi[]; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [etki, setEtki] = useState<YetkiEtkisi | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        rolApi.onizle(rol.id, yetkiler).then(setEtki).catch(e => { showToast(getUserErrorMessage(e, 'Değişikliğin etkisi hesaplanamadı.'), 'error'); onClose(); });
        // Pencere açılırken bir kez hesaplanır.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { onayda } = await rolApi.yetkiler(rol.id, yetkiler, gerekce.trim());
            showToast(onayda ? 'Yetki değişikliği onaya gönderildi.' : 'Yetkiler değiştirildi.', 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yetkiler değiştirilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    const kisi = rol.kisiler.filter(k => k.isActive).length;
    return (
        <Modal
            isOpen onClose={onClose} size="lg" title="Yetki Değişikliği" altBaslik={rol.name} isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText={onayDugmesi(etki, 'Kaydet')} loading={bekliyor} disabled={yazin(gerekce, 'Gerekçeyi', GEREKCE_EN_AZ)} bekle={!etki} onSubmit={kaydet} />}
        >
            {!etki ? <LoadingState message="Değişiklik hesaplanıyor..." /> : (
                <div className="space-y-5">
                    <p className="text-sm text-slate-600">{kisi ? `Bu rolü taşıyan ${kisi} kişiyi etkiler.` : 'Bu rol şu an kimsede yok.'}</p>
                    <YetkiFarki fark={etki} />
                    <CakismaUyarisi cakisma={etki.cakisma} />
                    <DegisiklikOnayi etki={etki} gerekce={gerekce} onGerekce={setGerekce} />
                </div>
            )}
        </Modal>
    );
}
