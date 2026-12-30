'use client';

import { useEffect, useState } from 'react';
import { Inbox, PlugZap, Send } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import { useAuth } from '@/context/AuthContext';
import { epostaApi, type BaglantiDurumu } from '@/lib/eposta-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime } from '@/lib/format-utils';

const YONTEM = { SMTP: 'Kurumun e-posta sunucusu (SMTP)', MICROSOFT365: 'Microsoft 365' };
const KUTU_YONTEMI = { IMAP: 'IMAP', MICROSOFT365: 'Microsoft 365' };

/** Sunucu adresi ve şifresi ekrandan girilmez; bilgi teknolojileri sunucunun ayar dosyasına yazar. */
export default function EpostaBaglantisi() {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [durum, setDurum] = useState<BaglantiDurumu | null>(null);
    const [hata, setHata] = useState('');
    const [kime, setKime] = useState(user?.email ?? '');
    const [bekliyor, setBekliyor] = useState(false);
    const [sonuc, setSonuc] = useState<{ hata: string | null } | null>(null);
    useEffect(() => { epostaApi.baglanti().then(setDurum).catch(e => setHata(getUserErrorMessage(e, 'Bağlantı bilgisi okunamadı.'))); }, []);
    const dene = async () => {
        setBekliyor(true);
        setSonuc(null);
        try {
            setSonuc(await epostaApi.dene(kime.trim()));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Deneme e-postası gönderilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    if (hata) return <EmptyState variant="error" title="Bağlantı bilgisi açılamadı" description={hata} />;
    if (!durum) return <LoadingState message="Bağlantı bilgisi yükleniyor..." />;
    const kutu = durum.etikKutu;
    return (
        <div className="space-y-5">
            {durum.eksik.length > 0 && <Alert variant="warning" title="E-posta gönderimi kurulmamış" description={`Bilgi teknolojileri sunucunun ayar dosyasına şu bilgileri yazar: ${durum.eksik.join(', ')}. O zamana kadar bildirimler yalnızca sistem içinde görünür.`} />}
            <SectionCard title="Sunucu" icon={<PlugZap size={16} />} compact>
                <DetailMetaGrid items={[
                    { label: 'Gönderim Yolu', value: durum.yontem ? YONTEM[durum.yontem] : 'Tanımlı değil' }, { label: 'Sunucu', value: durum.sunucu },
                    { label: 'Gönderen Adres', value: durum.gonderen },
                ]} />
            </SectionCard>
            <SectionCard title="Etik Hat Posta Kutusu" icon={<Inbox size={16} />} compact>
                <div className="space-y-4">
                    <DetailMetaGrid items={[
                        { label: 'Adres', value: durum.etikGonderen ?? 'Tanımlı değil' },
                        { label: 'Okuma Yolu', value: kutu.yontem ? KUTU_YONTEMI[kutu.yontem] : 'Kapalı' }, { label: 'Son Okuma', value: formatDateTime(kutu.sonOkuma) },
                    ]} />
                    {!kutu.yontem && <p className="text-sm text-slate-600">E-postayla gelen bildirimler okunmuyor. Etik bildirimler yalnızca formdan ve elle kayıtla alınır.</p>}
                    {kutu.hata && <Alert variant="error" size="sm" title="Kutu okunamıyor" description={kutu.hata} />}
                    {kutu.bekleyen > 0 && <Alert variant="warning" size="sm" title={`${kutu.bekleyen} e-posta kaydedilemedi`} description="Kutuda okunmamış duruyor ve iki dakikada bir yeniden deneniyor." />}
                </div>
            </SectionCard>
            <SectionCard title="Deneme E-postası" icon={<Send size={16} />} compact>
                <div className="space-y-4">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="w-full max-w-md"><FormInput label="Gönderilecek Adres" type="email" value={kime} onChange={e => setKime(e.target.value)} /></div>
                        <div className="flex h-[42px] items-center"><Button isLoading={bekliyor} disabled={!/^\S+@\S+\.\S+$/.test(kime.trim()) && 'Denemenin gönderileceği e-posta adresini yazın.'} onClick={dene}>Gönder</Button></div>
                    </div>
                    {sonuc && <Alert variant={sonuc.hata ? 'error' : 'success'} size="sm" title={sonuc.hata ? 'E-posta gönderilemedi' : 'E-posta gönderildi'} description={sonuc.hata ?? 'Birkaç dakika içinde gelmezse Outlook\'ta Önemsiz E-posta klasörüne bakın. Orada da yoksa kurumun e-posta güvenlik filtresi tutmuş olabilir.'} />}
                </div>
            </SectionCard>
        </div>
    );
}
