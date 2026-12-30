import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { kullaniciApi, type HesapSecenekleri, type KisiBilgisi, type KullaniciDetayi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { GEREKCE_EN_AZ } from './DegisiklikOnayi';
import GeciciSifrePenceresi from './GeciciSifrePenceresi';
import { eksikler, yazin } from '@/lib/kapali';

/** Yeni kullanıcı ya da kullanıcının kimlik ve iletişim bilgileri */
export default function KullaniciPenceresi({ kisi, onClose, onKaydedildi }: { kisi?: KullaniciDetayi; onClose: () => void; onKaydedildi: (id: string) => void }) {
    const { showToast } = useToast();
    const [ilk] = useState<KisiBilgisi>({
        displayName: kisi?.displayName ?? '', title: kisi?.title ?? '', registerNumber: kisi?.registerNumber ?? '', email: kisi?.email ?? '', phoneNumber: kisi?.phoneNumber ?? '', jobStartDate: kisi?.jobStartDate?.slice(0, 10) ?? '', birimId: kisi?.birimId ?? '',
    });
    const [form, setForm] = useState(ilk);
    const [hesap, setHesap] = useState({ username: '', yerel: false, roller: [] as string[], gerekce: '' });
    const [secenekler, setSecenekler] = useState<HesapSecenekleri | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const [acilan, setAcilan] = useState<{ id: string; sifre: string } | null>(null);
    useEffect(() => { kullaniciApi.secenekler().then(setSecenekler).catch(e => showToast(getUserErrorMessage(e, 'Birim ve rol listesi okunamadı.'), 'error')); }, [showToast]);
    const yaz = (alan: keyof KisiBilgisi) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [alan]: e.target.value }));
    const acilDurum = !!secenekler?.sirketHesabi && hesap.yerel;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            if (kisi) {
                await kullaniciApi.guncelle(kisi.id, form);
                showToast('Kullanıcı bilgileri kaydedildi.', 'success');
                return onKaydedildi(kisi.id);
            }
            const s = await kullaniciApi.ekle({ ...form, ...hesap, username: hesap.username.trim(), yerel: hesap.yerel || !secenekler!.sirketHesabi, gerekce: hesap.gerekce.trim() || undefined });
            showToast(s.onayda ? 'Kullanıcı eklendi, rolleri onaya gönderildi.' : 'Kullanıcı eklendi.', 'success');
            if (s.geciciSifre) setAcilan({ id: s.id, sifre: s.geciciSifre }); else onKaydedildi(s.id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kullanıcı kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    if (acilan) return <GeciciSifrePenceresi kisi={form.displayName} sifre={acilan.sifre} onClose={() => onKaydedildi(acilan.id)} />;

    const eksik = eksikler(yazin(form.displayName, 'Ad soyadı', 3), !kisi && yazin(hesap.username, 'Kullanıcı adını', 3), acilDurum && yazin(hesap.gerekce, 'Gerekçeyi', GEREKCE_EN_AZ));
    return (
        <Modal
            isOpen onClose={onClose} size="lg" title={kisi ? 'Kullanıcıyı Düzenle' : 'Yeni Kullanıcı'} altBaslik={kisi?.displayName} isBusy={bekliyor} kaydedilmemis={JSON.stringify(form) !== JSON.stringify(ilk) || !!hesap.username}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksik} bekle={!secenekler} onSubmit={kaydet} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {!kisi && secenekler?.sirketHesabi && (
                    <div className="sm:col-span-2">
                        <RadioGroup
                            direction="horizontal" kart value={hesap.yerel ? 'yerel' : 'sirket'} onChange={v => setHesap(h => ({ ...h, yerel: v === 'yerel' }))}
                            options={[{ value: 'sirket', label: 'Şirket hesabı', description: 'Bilgisayarını açtığı kullanıcı adı ve şifreyle girer' }, { value: 'yerel', label: 'Yerel hesap', description: 'Şirket hesapları çalışmadığında kullanılır. Bu hesapla her girişte sistem yöneticilerine bildirim gider' }]}
                        />
                    </div>
                )}
                <FormInput label="Ad Soyad" required maxLength={150} value={form.displayName} onChange={yaz('displayName')} />
                {kisi
                    ? <FormInput label="Sicil No" maxLength={40} value={form.registerNumber} onChange={yaz('registerNumber')} />
                    : <FormInput label="Kullanıcı Adı" required maxLength={60} helperText={secenekler?.sirketHesabi && !hesap.yerel ? 'Kişinin bilgisayarını açarken kullandığı ad' : undefined} value={hesap.username} onChange={e => setHesap(h => ({ ...h, username: e.target.value }))} />}
                <CustomSelect label="Birim" showSearch placeholder="Birim seçin" value={form.birimId} onChange={v => setForm(f => ({ ...f, birimId: String(v) }))} options={[{ value: '', label: 'Birim yok' }, ...(secenekler?.birimler ?? []).map(b => ({ value: b.id, label: b.name }))]} />
                <CustomSelect label="Ünvan" showSearch placeholder="Ünvan seçin" value={form.title} onChange={v => setForm(f => ({ ...f, title: String(v) }))} options={[...new Set([...(secenekler?.titles ?? []), ...(form.title ? [form.title] : [])])].map(t => ({ value: t, label: t }))} />
                {!kisi && <FormInput label="Sicil No" maxLength={40} value={form.registerNumber} onChange={yaz('registerNumber')} />}
                <DatePicker label="İşe Başlama Tarihi" value={form.jobStartDate} onChange={jobStartDate => setForm(f => ({ ...f, jobStartDate }))} />
                <FormInput label="E-posta" type="email" maxLength={200} value={form.email} onChange={yaz('email')} />
                <FormInput label="Telefon" type="tel" maxLength={30} value={form.phoneNumber} onChange={yaz('phoneNumber')} />
                {!kisi && (
                    <div className="space-y-4 sm:col-span-2">
                        <div>
                            <CustomSelect
                                label="Roller" isMulti showSearch placeholder="Rol seçin" value={hesap.roller} onChange={v => setHesap(h => ({ ...h, roller: v as string[] }))}
                                options={(secenekler?.roller ?? []).map(r => ({ value: r.id, label: r.name, subtitle: r.description || undefined }))}
                            />
                            <p className="mt-1.5 text-xs text-slate-500">Yetki veren rolü ilgili modülün yöneticisi onaylar.</p>
                        </div>
                        {(acilDurum || hesap.roller.length > 0) && <FormTextarea label="Gerekçe" required={acilDurum} rows={2} maxLength={1000} helperText={acilDurum ? 'En az 10 karakter' : undefined} value={hesap.gerekce} onChange={e => setHesap(h => ({ ...h, gerekce: e.target.value }))} />}
                    </div>
                )}
            </div>
        </Modal>
    );
}
