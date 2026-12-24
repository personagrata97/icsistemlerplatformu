import { useState } from 'react';
import { User } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import SectionCard from '@/components/ui/SectionCard';
import { getUserErrorMessage } from '@/lib/error-utils';
import { profileApi, type Bilgilerim } from '@/lib/profile-api';

interface BilgilerimFormuProps { kisi: Bilgilerim; onKaydedildi: () => Promise<void>; /** Birim portalında yalnızca telefon girilir */ yalnizIletisim?: boolean; actions?: React.ReactNode }

const liste = (metin: string) => metin.split(',').map(s => s.trim()).filter(Boolean);

/** Kişinin kendi değiştirebildiği bilgiler */
export default function BilgilerimFormu({ kisi, onKaydedildi, yalnizIletisim, actions }: BilgilerimFormuProps) {
    const { showToast } = useToast();
    const ilk = { telefon: kisi.phoneNumber ?? '', uzmanlik: kisi.skills.join(', '), diller: kisi.languages.join(', '), ozet: kisi.summary ?? '' };
    const [form, setForm] = useState(ilk);
    const [mesgul, setMesgul] = useState(false);
    const degisti = (Object.keys(ilk) as (keyof typeof ilk)[]).some(a => form[a] !== ilk[a]);

    const kaydet = async () => {
        setMesgul(true);
        try {
            await profileApi.guncelle({ phoneNumber: form.telefon, ...(!yalnizIletisim && { summary: form.ozet, skills: liste(form.uzmanlik), languages: liste(form.diller) }) });
            showToast('Bilgileriniz kaydedildi.', 'success');
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilgileriniz kaydedilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <SectionCard title={yalnizIletisim ? 'İletişim Bilgileri' : 'Kişisel Bilgiler'} icon={<User />} actions={actions}>
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <FormInput label="Telefon" type="tel" maxLength={30} value={form.telefon} onChange={e => setForm({ ...form, telefon: e.target.value })} />
                    {!yalnizIletisim && <FormInput label="Yabancı Diller" helperText="Virgülle ayırın" value={form.diller} onChange={e => setForm({ ...form, diller: e.target.value })} />}
                    {!yalnizIletisim && <FormInput label="Uzmanlık Alanları" helperText="Virgülle ayırın" value={form.uzmanlik} onChange={e => setForm({ ...form, uzmanlik: e.target.value })} />}
                </div>
                {!yalnizIletisim && <FormTextarea label="Mesleki Özet" rows={3} maxLength={2000} value={form.ozet} onChange={e => setForm({ ...form, ozet: e.target.value })} />}
                <div className="flex justify-end"><Button size="sm" disabled={!degisti} isLoading={mesgul} onClick={kaydet}>Kaydet</Button></div>
            </div>
        </SectionCard>
    );
}
