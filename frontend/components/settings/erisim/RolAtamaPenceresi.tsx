import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { kullaniciApi, type HesapSecenekleri, type KullaniciDetayi, type YetkiEtkisi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import DegisiklikOnayi, { GEREKCE_EN_AZ, onayDugmesi } from './DegisiklikOnayi';
import YetkiFarki, { CakismaUyarisi } from './YetkiFarki';
import { yazin } from '@/lib/kapali';

const ayni = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** Kişinin rolleri. Seçim değiştikçe verilecek ve kaldırılacak yetkiler hesaplanır. */
export default function RolAtamaPenceresi({ kisi, onClose, onDegisti }: { kisi: KullaniciDetayi; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const ilk = kisi.roller.map(r => r.id);
    const [secili, setSecili] = useState(ilk);
    const [secenekler, setSecenekler] = useState<HesapSecenekleri | null>(null);
    const [etki, setEtki] = useState<YetkiEtkisi | null>(null);
    const [engel, setEngel] = useState('');
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const degisti = !ayni(ilk, secili);

    useEffect(() => { kullaniciApi.secenekler().then(setSecenekler).catch(e => showToast(getUserErrorMessage(e, 'Roller okunamadı.'), 'error')); }, [showToast]);
    useEffect(() => {
        setEtki(null);
        setEngel('');
        if (!degisti) return;
        let gecerli = true;
        kullaniciApi.onizle(kisi.id, 'ROL', secili).then(e => gecerli && setEtki(e)).catch(e => gecerli && setEngel(getUserErrorMessage(e, 'Değişikliğin etkisi hesaplanamadı.')));
        return () => { gecerli = false; };
    }, [kisi.id, secili, degisti]);

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { onayda } = await kullaniciApi.roller(kisi.id, secili, gerekce.trim());
            showToast(onayda ? 'Rol değişikliği onaya gönderildi.' : 'Roller değiştirildi.', 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Roller değiştirilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onClose} size="lg" title="Rolleri Değiştir" altBaslik={kisi.displayName} isBusy={bekliyor} kaydedilmemis={degisti}
            footer={<ModalFooter onCancel={onClose} submitText={onayDugmesi(etki, 'Kaydet')} loading={bekliyor} disabled={yazin(gerekce, 'Gerekçeyi', GEREKCE_EN_AZ)} bekle={!etki} onSubmit={kaydet} />}
        >
            <div className="space-y-5">
                <CustomSelect
                    label="Roller" isMulti showSearch placeholder="Rol seçilmedi" value={secili} onChange={v => setSecili(v as string[])}
                    options={(secenekler?.roller ?? kisi.roller.map(r => ({ ...r, description: null }))).map(r => ({ value: r.id, label: r.name, subtitle: r.description || undefined }))}
                />
                {engel && <p className="text-sm text-red-600">{engel}</p>}
                {etki && (
                    <>
                        <YetkiFarki fark={etki} />
                        <CakismaUyarisi cakisma={etki.cakisma} />
                        <DegisiklikOnayi etki={etki} gerekce={gerekce} onGerekce={setGerekce} />
                    </>
                )}
            </div>
        </Modal>
    );
}
