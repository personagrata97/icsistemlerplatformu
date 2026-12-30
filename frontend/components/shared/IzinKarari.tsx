'use client';

import { useEffect, useState } from 'react';
import IzinAyrintisi, { IzinListesi, IzinSatiri, isSatirlari } from '@/components/shared/IzinAyrintisi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { IZIN, izinApi, izinBekliyor, type Izin, type IzinEtkisi } from '@/lib/izin-api';
import { yazin } from '@/lib/kapali';

/** Yöneticinin izin talebini değerlendirdiği pencere: aşama, kişinin o tarihlerdeki işleri ve ekipte izinli olanlar. Onaylı izin buradan iptal edilir. */
export default function IzinKarari({ izin, kisi, onKapat, onDegisti }: { izin: Izin; kisi: string; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const [etki, setEtki] = useState<IzinEtkisi | null>(null);
    const bekliyor = izinBekliyor(izin.status), bitti = !bekliyor && izin.status !== IZIN.ONAYLI;
    useEffect(() => { izinApi.etkisi(izin.id).then(setEtki).catch(e => showToast(getUserErrorMessage(e, 'Ekibin durumu okunamadı.'), 'error')); }, [izin.id, showToast]);

    const kararVer = async (karar: string, ileti: string) => {
        setMesgul(true);
        try {
            await izinApi.karar(izin.id, karar, gerekce);
            showToast(ileti, 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title={bekliyor ? 'İzin Talebi' : 'İzin'} altBaslik={kisi}
            footer={bitti ? <ModalFooter onCancel={onKapat} cancelText="Kapat" /> : bekliyor ? (
                <ModalFooter onCancel={onKapat} submitText="Onayla" onSubmit={() => kararVer(IZIN.ONAYLI, 'İzin onaylandı.')} loading={mesgul}>
                    <Button variant="danger" bekle={mesgul} disabled={yazin(gerekce, 'Ret nedenini nota')} onClick={() => kararVer(IZIN.RET, 'İzin talebi reddedildi.')}>Reddet</Button>
                </ModalFooter>
            ) : <ModalFooter onCancel={onKapat} submitText="İzni İptal Et" submitVariant="danger" onSubmit={() => kararVer(IZIN.IPTAL, 'İzin iptal edildi.')} loading={mesgul} disabled={yazin(gerekce, 'İptal gerekçesini')} />}
        >
            <div className="space-y-4">
                <IzinAyrintisi izin={izin} sahibi={kisi} onaylayanlar={etki?.onaylayanlar ?? []} />
                {!bitti && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <IzinListesi baslik="Bu tarihlerdeki işleri" bos={!etki ? 'Yükleniyor' : etki.isler.length ? null : 'Görevi ya da eğitimi yok'}>{etki && isSatirlari(etki.isler)}</IzinListesi>
                        <IzinListesi baslik="Ekipten aynı tarihlerde izinli olanlar" bos={!etki ? 'Yükleniyor' : etki.izinliler.length ? null : `${etki.ekip} kişilik ekipte başka izinli yok`}>
                            {etki?.izinliler.map((k, n) => <IzinSatiri key={n} {...k} ek={k.bekliyor ? 'onay bekliyor' : undefined} />)}
                        </IzinListesi>
                    </div>
                )}
                {!bitti && <FormTextarea label={bekliyor ? 'Not' : 'İptal Gerekçesi'} helperText={bekliyor ? 'Talebi reddederken nedenini yazın.' : undefined} required={!bekliyor} rows={2} maxLength={1000} value={gerekce} onChange={e => setGerekce(e.target.value)} />}
            </div>
        </Modal>
    );
}
