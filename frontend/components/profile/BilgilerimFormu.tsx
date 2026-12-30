import { useState } from 'react';
import { User } from 'lucide-react';
import AyarSatiri from '@/components/settings/AyarSatiri';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import SectionCard from '@/components/ui/SectionCard';
import { getUserErrorMessage } from '@/lib/error-utils';
import { profileApi, type Bilgilerim } from '@/lib/profile-api';
import { DEGISIKLIK_YOK } from '@/lib/kapali';

interface BilgilerimFormuProps { kisi: Bilgilerim; onKaydedildi: () => Promise<void>; /** Birim Portalı'nda mesleki bilgiler ve doğum günü sorulmaz */ yalnizIletisim?: boolean; actions?: React.ReactNode }

const YOK = { value: '', label: 'Seçilmedi' };
const iki = (n: number) => String(n).padStart(2, '0');
const sayilar = (son: number) => Array.from({ length: son }, (_, i) => ({ value: iki(i + 1), label: String(i + 1) }));
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'].map((label, i) => ({ value: iki(i + 1), label }));
const liste = (metin: string) => metin.split(',').map(s => s.trim()).filter(Boolean);

/** Kişinin kendi değiştirebildiği bilgiler */
export default function BilgilerimFormu({ kisi, onKaydedildi, yalnizIletisim, actions }: BilgilerimFormuProps) {
    const { showToast } = useToast();
    const ilk = { telefon: kisi.phoneNumber ?? '', uzmanlik: kisi.skills.join(', '), diller: kisi.languages.join(', '), ozet: kisi.summary ?? '', ay: kisi.birthDay?.slice(0, 2) ?? '', gun: kisi.birthDay?.slice(3) ?? '', gorunsun: !kisi.celebrationsHidden, eposta: kisi.epostaBildirimi };
    const [form, setForm] = useState(ilk);
    const [mesgul, setMesgul] = useState(false);
    const degisti = (Object.keys(ilk) as (keyof typeof ilk)[]).some(a => form[a] !== ilk[a]);

    const yarimTarih = !form.ay !== !form.gun;
    const aydakiGun = form.ay ? new Date(2024, Number(form.ay), 0).getDate() : 31;

    const kaydet = async () => {
        setMesgul(true);
        try {
            await profileApi.guncelle({ phoneNumber: form.telefon, epostaBildirimi: form.eposta, ...(!yalnizIletisim && { birthDay: form.ay && form.gun ? `${form.ay}-${form.gun}` : '', celebrationsHidden: !form.gorunsun, summary: form.ozet, skills: liste(form.uzmanlik), languages: liste(form.diller) }) });
            showToast('Bilgileriniz kaydedildi.', 'success');
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilgileriniz kaydedilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <SectionCard title="Kişisel Bilgiler" icon={<User />} actions={actions}>
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormInput label="Telefon" type="tel" maxLength={30} value={form.telefon} onChange={e => setForm({ ...form, telefon: e.target.value })} />
                    {!yalnizIletisim && <div className="grid grid-cols-2 items-end gap-3">
                        <CustomSelect label="Doğum Günü" placeholder="Gün" value={form.gun} options={[YOK, ...sayilar(aydakiGun)]} onChange={v => setForm({ ...form, gun: String(v) })} />
                        <CustomSelect ariaLabel="Doğum Ayı" placeholder="Ay" value={form.ay} options={[YOK, ...AYLAR]} onChange={v => setForm(f => ({ ...f, ay: String(v), gun: v && Number(f.gun) > new Date(2024, Number(v), 0).getDate() ? '' : f.gun }))} />
                    </div>}
                    {!yalnizIletisim && <FormInput label="Yabancı Diller" helperText="Virgülle ayırın" value={form.diller} onChange={e => setForm({ ...form, diller: e.target.value })} />}
                    {!yalnizIletisim && <FormInput label="Uzmanlık Alanları" helperText="Virgülle ayırın" value={form.uzmanlik} onChange={e => setForm({ ...form, uzmanlik: e.target.value })} />}
                </div>
                {!yalnizIletisim && <FormTextarea label="Mesleki Özet" rows={3} maxLength={2000} value={form.ozet} onChange={e => setForm({ ...form, ozet: e.target.value })} />}
                <div className="divide-y divide-slate-100">
                    {!yalnizIletisim && <AyarSatiri ad="Doğum günümü, kıdem yılımı ve terfimi ekip arkadaşlarım görsün" acik={form.gorunsun} onDegis={gorunsun => setForm({ ...form, gorunsun })} />}
                    <AyarSatiri ad="Okumadığım iş bildirimleri e-postayla da gelsin" acik={form.eposta} onDegis={eposta => setForm({ ...form, eposta })} />
                </div>
                <div className="flex justify-end"><Button size="sm" disabled={!degisti ? DEGISIKLIK_YOK : yarimTarih && 'Doğum gününün gününü ve ayını birlikte seçin.'} isLoading={mesgul} onClick={kaydet}>Kaydet</Button></div>
            </div>
        </SectionCard>
    );
}
