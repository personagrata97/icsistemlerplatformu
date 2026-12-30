import { useState } from 'react';
import { farkTablosu } from '@/components/settings/ParametreKaydi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { gunu } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { akisApi, type AkisAyari, type AkisDetayi, type AkisFarki } from '@/lib/is-akisi-api';
import { eksikler, yazin } from '@/lib/kapali';

const EN_AZ_GEREKCE = 10;

/** Değişecek kurallar, gerekçesi, başlangıç günü ve hangi kayıtlara uygulanacağı */
export default function AkisKaydiPenceresi({ akis, ayar, onizleme, onKapat, onKaydedildi }: {
    akis: AkisDetayi; ayar: AkisAyari; onizleme: { farklar: AkisFarki[]; dogrudan: boolean }; onKapat: () => void; onKaydedildi: () => void;
}) {
    const { showToast } = useToast();
    const bugun = gunu(new Date());
    const [gerekce, setGerekce] = useState('');
    const [gun, setGun] = useState(akis.gelecek ? gunu(akis.gelecek) : bugun);
    const [kapsam, setKapsam] = useState<'YENI' | 'HEPSI'>('YENI');
    const [isleniyor, setIsleniyor] = useState(false);
    const kaydet = async () => {
        setIsleniyor(true);
        try {
            const { dogrudan } = await akisApi.kaydet(akis.kod, { ayar, gerekce: gerekce.trim(), yururluk: gun, acikKayitlar: kapsam === 'HEPSI' });
            showToast(!dogrudan ? 'Değişiklik onaya gönderildi.' : gun > bugun ? 'İş akışı kaydedildi, seçilen gün yürürlüğe girecek.' : 'İş akışı değişti.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İş akışı kaydedilemedi.'), 'error');
            setIsleniyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onKapat} title="Değişiklikleri Kaydet" altBaslik={akis.ad} size="lg" isBusy={isleniyor} kaydedilmemis={!!gerekce.trim()}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} submitText={onizleme.dogrudan ? 'Kaydet' : 'Onaya Gönder'} loading={isleniyor} disabled={eksikler(yazin(gerekce, 'Gerekçeyi', EN_AZ_GEREKCE), gun < bugun && 'Yürürlük tarihi bugünden önce olamaz.')} />}
        >
            <div className="space-y-5">
                {farkTablosu(onizleme.farklar)}
                <FormTextarea label="Gerekçe" required rows={2} maxLength={1000} helperText={`En az ${EN_AZ_GEREKCE} karakter`} placeholder="Neden değişiyor?" value={gerekce} onChange={e => setGerekce(e.target.value)} />
                <div className="sm:w-1/2"><DatePicker label="Yürürlük Tarihi" required value={gun} onChange={setGun} /></div>
                {gun && gun < bugun && <Alert size="sm" variant="error" title="Yürürlük tarihi geçmiş bir gün olamaz." />}
                <RadioGroup
                    label="Hangi Kayıtlara Uygulansın?" value={kapsam} onChange={v => setKapsam(v as typeof kapsam)}
                    options={[
                        { value: 'YENI', label: 'Yalnızca yeni kayıtlar', description: akis.acikKayit ? `Devam eden ${akis.acikKayit} kayıt önceki kurallarla tamamlanır.` : 'Şu anda devam eden kayıt yok.' },
                        { value: 'HEPSI', label: 'Devam eden kayıtlar da', description: 'Yürürlük gününden sonra yapılacak bütün işlemler yeni kurallara göre ilerler.' },
                    ]}
                />
                {!onizleme.dogrudan && <Alert size="sm" title="Değişiklik, başka bir yetkili onaylayınca yürürlüğe girer." />}
            </div>
        </Modal>
    );
}
