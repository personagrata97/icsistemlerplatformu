'use client';

import React, { useEffect, useState } from 'react';
import GeciciSifrePenceresi from '@/components/settings/erisim/GeciciSifrePenceresi';
import KadroUnvani from '@/components/shared/KadroUnvani';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useAuth } from '@/context/AuthContext';
import { EKIP_YONETICISI, ekipApi, type EkipModulu, type EkipUyesi, type EkipUyesiGirisi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler, yazin } from '@/lib/kapali';

/** Personelin kimlik ve iletişim bilgileri. Eğitim, sertifika ve özgeçmiş personel sayfasından girilir. */
export default function PersonelPenceresi({ modul, uye, onKapat, onKaydedildi }: { modul: EkipModulu; uye: EkipUyesi | null; onKapat: () => void; onKaydedildi: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [kullaniciAdi, setKullaniciAdi] = useState('');
    const [form, setForm] = useState<EkipUyesiGirisi>({
        displayName: uye?.displayName ?? '', title: uye?.title ?? '', registerNumber: uye?.registerNumber ?? '', email: uye?.email ?? '', phoneNumber: uye?.phoneNumber ?? '', jobStartDate: uye?.jobStartDate?.slice(0, 10) ?? '', rol: uye?.rol ?? '',
    });
    const [roller, setRoller] = useState<{ code: string; name: string }[]>([]);
    const [mesgul, setMesgul] = useState(false);
    const [sifre, setSifre] = useState<string | null>(null);
    const yaz = (alan: keyof EkipUyesiGirisi) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [alan]: e.target.value }));
    // Yöneticinin rolünü sistem yöneticisi verir; kimse kendi rolünü değiştiremez.
    const rolSecilir = roller.length > 1 && (!uye || (!!uye.rol && uye.id !== user?.id));
    useEffect(() => {
        ekipApi.roller(modul).then(r => { setRoller(r); if (!uye) setForm(f => ({ ...f, rol: r[0]?.code ?? '' })); }).catch(e => showToast(getUserErrorMessage(e, 'Roller okunamadı.'), 'error'));
    }, [modul, uye, showToast]);

    const kaydet = async () => {
        setMesgul(true);
        try {
            const giris = { ...form, rol: rolSecilir ? form.rol : undefined };
            const yeni = uye ? await ekipApi.guncelle(modul, uye.id, giris).then(() => null) : await ekipApi.ekle(modul, { ...giris, username: kullaniciAdi.trim() });
            showToast(uye ? 'Personel bilgileri kaydedildi.' : 'Personel ekibe eklendi.', 'success');
            if (yeni?.geciciSifre) setSifre(yeni.geciciSifre); else onKapat();
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Personel kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    if (sifre) return <GeciciSifrePenceresi kisi={form.displayName} sifre={sifre} onClose={onKapat} />;
    return (
        <Modal
            isOpen onClose={onKapat} title={uye ? 'Personeli Düzenle' : 'Yeni Personel'} altBaslik={uye?.displayName} size="lg" isBusy={mesgul}
            footer={<ModalFooter onCancel={onKapat} submitText="Kaydet" submitYetki={EKIP_YONETICISI[modul]} loading={mesgul} disabled={eksikler(yazin(form.displayName, 'Ad soyadı', 3), !uye && yazin(kullaniciAdi, 'Kullanıcı adını', 3))} onSubmit={kaydet} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput label="Ad Soyad" required maxLength={150} value={form.displayName} onChange={yaz('displayName')} />
                {uye ? <FormInput label="Kullanıcı Adı" value={uye.username} disabled="Kullanıcı adı Ayarlar modülünden değiştirilir." /> : <FormInput label="Kullanıcı Adı" required maxLength={60} helperText="Kişinin bilgisayarını açarken kullandığı ad" value={kullaniciAdi} onChange={e => setKullaniciAdi(e.target.value)} />}
                <KadroUnvani modul={modul} value={form.title} onChange={title => setForm(f => ({ ...f, title }))} />
                {rolSecilir && <CustomSelect label="Rol" required value={form.rol ?? ''} onChange={v => setForm(f => ({ ...f, rol: String(v) }))} options={roller.map(r => ({ value: r.code, label: r.name }))} />}
                <FormInput label="Sicil No" maxLength={40} value={form.registerNumber} onChange={yaz('registerNumber')} />
                <DatePicker label="İşe Başlama Tarihi" value={form.jobStartDate} onChange={jobStartDate => setForm(f => ({ ...f, jobStartDate }))} />
                <FormInput label="E-posta" type="email" maxLength={200} value={form.email} onChange={yaz('email')} />
                <FormInput label="Telefon" type="tel" maxLength={30} value={form.phoneNumber} onChange={yaz('phoneNumber')} />
            </div>
        </Modal>
    );
}
