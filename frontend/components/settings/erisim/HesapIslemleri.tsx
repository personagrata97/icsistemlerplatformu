import React, { useEffect, useState } from 'react';
import { Edit2, UserCog } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import FormInput from '@/components/ui/FormInput';
import IslemMenusu from '@/components/ui/IslemMenusu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { kullaniciApi, type HesapIslemi, type KullaniciDetayi, type YetkiEtkisi } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ISLEMLER, islemSirasi, type IslemKodu } from '@/lib/islemler';
import DegisiklikOnayi, { GEREKCE_EN_AZ, onayDugmesi } from './DegisiklikOnayi';
import GeciciSifrePenceresi from './GeciciSifrePenceresi';
import KullaniciPenceresi from './KullaniciPenceresi';
import RolAtamaPenceresi from './RolAtamaPenceresi';
import { eksikler, yazin } from '@/lib/kapali';

const MENU: [HesapIslemi, IslemKodu][] = [['kullaniciAdi', 'adDegistir'], ['sifre', 'sifreSifirla'], ['kilitAc', 'kilitAc'], ['sirketeBagla', 'sirketeBagla'], ['oturumKapat', 'oturumKapat'], ['etkin', 'etkinlestir'], ['pasif', 'pasifeAl'], ['sil', 'sil']];
type Onay = 'kilitAc' | 'sirketeBagla' | 'oturumKapat' | 'etkin' | 'pasif' | 'sil';

/** Hesabın üzerinde yapılabilen işlemler. Hangilerinin açık olduğunu sunucu belirler. */
export default function HesapIslemleri({ kisi, onDegisti, onSilindi }: { kisi: KullaniciDetayi; onDegisti: () => void; onSilindi: () => void }) {
    const { showToast } = useToast();
    const [pencere, setPencere] = useState<HesapIslemi | 'duzenle' | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [sifre, setSifre] = useState<string | null>(null);
    const ac = (p: typeof pencere) => { setGerekce(''); setPencere(p); };
    const bitti = () => { setPencere(null); onDegisti(); };

    const isler = kisi.acikIsler.map(i => `${i.sayi} ${i.ad}`).join(', ');
    const onaylar: Record<Onay, { baslik: string; ileti: string; dugme: string; ton: 'info' | 'warning' | 'danger'; gerekceli?: boolean; bitti: string; yap: () => Promise<unknown> }> = {
        kilitAc: { baslik: 'Kilidi Aç', ileti: `${kisi.displayName} hatalı denemeler nedeniyle kilitlenen hesabına yeniden girebilir.`, dugme: 'Kilidi Aç', ton: 'info', bitti: 'Hesabın kilidi açıldı.', yap: () => kullaniciApi.islem(kisi.id, 'kilit-ac') },
        sirketeBagla: { baslik: 'Şirket Hesabına Bağla', ileti: `${kisi.displayName} bundan sonra bilgisayarını açtığı kullanıcı adı ve şifreyle girer. Platformdaki şifresi silinir. Kullanıcı adının şirketteki adıyla aynı olduğundan emin olun: ${kisi.username}`, dugme: 'Bağla', ton: 'warning', bitti: 'Hesap şirket hesabına bağlandı.', yap: () => kullaniciApi.islem(kisi.id, 'sirket-hesabi') },
        oturumKapat: { baslik: 'Oturumları Kapat', ileti: `${kisi.displayName} adına açık ${kisi.acikOturum} oturum kapanır. Kaydetmediği değişiklikler kaybolabilir.`, dugme: 'Kapat', ton: 'warning', bitti: 'Açık oturumlar kapatıldı.', yap: () => kullaniciApi.islem(kisi.id, 'oturum-kapat') },
        etkin: { baslik: 'Kullanıcıyı Etkinleştir', ileti: `${kisi.displayName} önceki rolleriyle yeniden giriş yapabilir.`, dugme: 'Etkinleştir', ton: 'info', gerekceli: true, bitti: 'Kullanıcı etkinleştirildi.', yap: () => kullaniciApi.islem(kisi.id, 'etkin', gerekce.trim()) },
        pasif: { baslik: 'Kullanıcıyı Pasife Al', ileti: `${kisi.displayName} giriş yapamaz, açık oturumu kapanır. Kayıtları korunur.${isler ? ` Üzerinde ${isler} var. Başkasına devretmeleri için yöneticilerine bildirim gider.` : ''}`, dugme: 'Pasife Al', ton: 'danger', gerekceli: true, bitti: 'Kullanıcı pasife alındı.', yap: () => kullaniciApi.islem(kisi.id, 'pasif', gerekce.trim()) },
        sil: { baslik: 'Kullanıcıyı Sil', ileti: `${kisi.displayName} hiç giriş yapmadı ve adı hiçbir kayda geçmedi. Hesap silinecek.`, dugme: 'Sil', ton: 'danger', gerekceli: true, bitti: 'Kullanıcı silindi.', yap: () => kullaniciApi.sil(kisi.id, gerekce.trim()) },
    };
    const onay = pencere && pencere in onaylar ? onaylar[pencere as Onay] : null;
    const calistir = async () => {
        setBekliyor(true);
        try {
            await onay!.yap();
            showToast(onay!.bitti, 'success');
            if (pencere === 'sil') onSilindi(); else bitti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const satirlar = MENU.filter(([i]) => kisi.islemler[i]).map(([i, kod]) => ({ anahtar: kod, ...ISLEMLER[kod], onClick: () => ac(i) }));

    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={() => ac('duzenle')}>Düzenle</Button>
            {kisi.islemler.rol && <Button leftIcon={<UserCog size={16} />} onClick={() => ac('rol')}>Rolleri Değiştir</Button>}
            {satirlar.length > 0 && <IslemMenusu gorunum="dugme" satirlar={satirlar} cizgi={satirlar.findIndex(s => islemSirasi(s.anahtar as IslemKodu) >= islemSirasi('geriYukle'))} />}

            {pencere === 'duzenle' && <KullaniciPenceresi kisi={kisi} onClose={() => setPencere(null)} onKaydedildi={bitti} />}
            {pencere === 'rol' && <RolAtamaPenceresi kisi={kisi} onClose={() => setPencere(null)} onDegisti={bitti} />}
            {(pencere === 'sifre' || pencere === 'kullaniciAdi') && <HesapDegisikligi tur={pencere === 'sifre' ? 'SIFRE' : 'KULLANICI_ADI'} kisi={kisi} onClose={() => setPencere(null)} onBitti={s => { if (s) setSifre(s); bitti(); }} />}
            {sifre && <GeciciSifrePenceresi kisi={kisi.displayName} sifre={sifre} onClose={() => setSifre(null)} />}
            <ConfirmModal
                isOpen={!!onay} onClose={() => setPencere(null)} onConfirm={calistir} isLoading={bekliyor} title={onay?.baslik} message={onay?.ileti} confirmText={onay?.dugme} variant={onay?.ton}
                requireReason={onay?.gerekceli} reason={gerekce} onReasonChange={setGerekce}
            />
        </div>
    );
}

/** Şifre sıfırlama ve kullanıcı adı değişikliği; yetkili birinin hesabındaysa onaya gider. */
function HesapDegisikligi({ tur, kisi, onClose, onBitti }: { tur: 'SIFRE' | 'KULLANICI_ADI'; kisi: KullaniciDetayi; onClose: () => void; onBitti: (geciciSifre?: string) => void }) {
    const { showToast } = useToast();
    const [etki, setEtki] = useState<YetkiEtkisi | null>(null);
    const [ad, setAd] = useState(kisi.username);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const sifre = tur === 'SIFRE';
    useEffect(() => {
        kullaniciApi.onizle(kisi.id, tur).then(setEtki).catch(e => { showToast(getUserErrorMessage(e, 'Hesap okunamadı.'), 'error'); onClose(); });
        // Pencere açılırken bir kez okunur.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kisi.id, tur]);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            const s = sifre ? await kullaniciApi.sifre(kisi.id, gerekce.trim()) : await kullaniciApi.kullaniciAdi(kisi.id, ad.trim(), gerekce.trim());
            showToast(s.onayda ? 'Değişiklik onaya gönderildi.' : sifre ? 'Şifre sıfırlandı.' : 'Kullanıcı adı değiştirildi.', 'success');
            onBitti(s.geciciSifre);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
            setBekliyor(false);
        }
    };
    const adBozuk = !sifre && (ad.trim().length < 3 || ad.trim().toLowerCase() === kisi.username);
    return (
        <Modal
            isOpen onClose={onClose} size="md" title={sifre ? 'Şifre Sıfırla' : 'Kullanıcı Adını Değiştir'} altBaslik={kisi.displayName} isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText={onayDugmesi(etki, sifre ? 'Sıfırla' : 'Kaydet')} loading={bekliyor} disabled={eksikler(adBozuk && 'Kullanıcı adını yazın.', yazin(gerekce, 'Gerekçeyi', GEREKCE_EN_AZ))} bekle={!etki} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                {sifre
                    ? <p className="text-sm text-slate-600">Kişinin şifresi değişir, açık oturumları kapanır. 72 saat geçerli geçici şifre bir kez ekranda gösterilir{etki?.onay.length ? ', bu şifreyi talebi onaylayan kişi görüp iletir' : ''}.</p>
                    : <FormInput label="Kullanıcı Adı" required maxLength={60} helperText="Kişinin açık oturumları kapanır, yeni adıyla girer" value={ad} onChange={e => setAd(e.target.value)} />}
                <DegisiklikOnayi etki={etki} gerekce={gerekce} onGerekce={setGerekce} />
            </div>
        </Modal>
    );
}
