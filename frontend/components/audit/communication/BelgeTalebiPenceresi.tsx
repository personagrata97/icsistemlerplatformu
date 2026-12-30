'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import KanitAktarPenceresi, { kanitYeriVar } from '@/components/audit/communication/KanitAktarPenceresi';
import DosyaListesi from '@/components/shared/DosyaListesi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { ACIK_TALEP, BELGE_TALEBI, belgeTalebiApi, type BelgeTalebi, type TalepSecenekleri } from '@/lib/belge-talebi-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { DEGISIKLIK_YOK, eksikler, yazin } from '@/lib/kapali';
import { kanitApi } from '@/lib/kanit-api';

type Islem = 'kabul' | 'iade' | 'duzenle' | 'geriCek' | 'kanit';

/** Birimden istenen belge: birimin yanıtı, dosyaları ve müfettişin kararı */
export default function BelgeTalebiPenceresi({ denetimId, talep: t, duzenlenebilir, onClose, onDegisti }: { denetimId: string; talep: BelgeTalebi; duzenlenebilir: boolean; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast(), duzenler = useAuth().yetkili('AUDIT:EDIT') && duzenlenebilir;
    const [islem, setIslem] = useState<Islem | null>(null), [metin, setMetin] = useState(''), [ad, setAd] = useState(t.ad), [aciklama, setAciklama] = useState(t.aciklama ?? ''), [sonTarih, setSonTarih] = useState(''), [bekliyor, setBekliyor] = useState(false);
    const [yerler, setYerler] = useState<TalepSecenekleri | null>(null);
    const dosyaVar = t.dosyalar.length > 0, alinamadi = !!t.verilmemeNedeni;
    useEffect(() => { if (duzenler && dosyaVar) belgeTalebiApi.secenekler(denetimId).then(setYerler).catch(() => setYerler(null)); }, [denetimId, duzenler, dosyaVar]);

    const ac = (i: Islem) => { setMetin(''); setAd(t.ad); setAciklama(t.aciklama ?? ''); setSonTarih(i === 'duzenle' ? t.sonTarih.slice(0, 10) : ''); setIslem(i); };
    const yap = async (is: () => Promise<unknown>, mesaj: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(mesaj, 'success');
            setIslem(null);
            onDegisti();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'İşlem tamamlanamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (islem === 'kanit' && yerler) {
        return <KanitAktarPenceresi altBaslik={t.ad} yerler={yerler} parcalar={t.dosyalar.map(d => ({ value: d.id, label: d.ad, subtitle: kimNeZaman(d.yukleyen, d.tarih) }))} ekle={(hedef, dosyaId) => belgeTalebiApi.kanitYap(denetimId, t.id, { ...hedef, dosyaId })} onClose={() => setIslem(null)} onEklendi={() => { setIslem(null); onDegisti(); }} />;
    }
    if (islem && islem !== 'kanit') {
        const not = metin.trim(), ayni = ad.trim() === t.ad && aciklama.trim() === (t.aciklama ?? '') && sonTarih === t.sonTarih.slice(0, 10);
        const p = {
            kabul: { baslik: alinamadi ? 'Talebi Belge Alınmadan Kapat' : 'Belgeyi Kabul Et', dugme: alinamadi ? 'Nedeni Kabul Et' : 'Kabul Et', eksik: null, gonder: () => yap(() => belgeTalebiApi.kabul(denetimId, t.id, not), alinamadi ? 'Talep kapatıldı.' : 'Belge kabul edildi.') },
            iade: { baslik: 'Birime İade Et', dugme: 'İade Et', eksik: eksikler(yazin(metin, 'İade gerekçesini', 10), !sonTarih && 'Yeni son günü seçin.'), gonder: () => yap(() => belgeTalebiApi.iade(denetimId, t.id, { gerekce: not, sonTarih }), 'Talep birime iade edildi.') },
            duzenle: { baslik: 'Talebi Düzenle', dugme: 'Kaydet', eksik: eksikler(yazin(ad, 'Belgenin adını'), !sonTarih && 'Son günü seçin.', ayni && DEGISIKLIK_YOK), gonder: () => yap(() => belgeTalebiApi.duzenle(denetimId, t.id, { ad: ad.trim(), aciklama: aciklama.trim(), sonTarih }), 'Talep değiştirildi, birime bildirildi.') },
            geriCek: { baslik: 'Talebi Geri Çek', dugme: 'Geri Çek', eksik: yazin(metin, 'Gerekçeyi', 10), gonder: () => yap(() => belgeTalebiApi.geriCek(denetimId, t.id, not), 'Talep geri çekildi, birime bildirildi.') },
        }[islem];
        return (
            <Modal key={islem} isOpen size="md" title={p.baslik} altBaslik={t.ad} isBusy={bekliyor} onClose={() => setIslem(null)} footer={<ModalFooter onCancel={() => setIslem(null)} onSubmit={p.gonder} submitText={p.dugme} loading={bekliyor} disabled={p.eksik} />}>
                <div className="space-y-4">
                    {islem === 'duzenle' && <FormInput label="Belge" required maxLength={200} value={ad} onChange={e => setAd(e.target.value)} />}
                    {islem === 'duzenle' && <FormTextarea label="Açıklama" rows={3} maxLength={1000} value={aciklama} onChange={e => setAciklama(e.target.value)} />}
                    {islem !== 'duzenle' && <FormTextarea label={islem === 'kabul' ? 'Not' : islem === 'iade' ? 'İade Gerekçesi' : 'Gerekçe'} required={islem !== 'kabul'} helperText={islem === 'iade' ? 'Birim bu yazıyı görür. Eksik ya da yanlış olanı açıkça yazın.' : undefined} rows={4} maxLength={1000} value={metin} onChange={e => setMetin(e.target.value)} />}
                    {(islem === 'duzenle' || islem === 'iade') && <DatePicker label={islem === 'iade' ? 'Yeni Son Gün' : 'Son Gün'} required value={sonTarih} onChange={setSonTarih} />}
                </div>
            </Modal>
        );
    }

    const inceleniyor = t.durum === BELGE_TALEBI.INCELENIYOR, sonuclandi = t.durum === BELGE_TALEBI.ALINDI || t.durum === BELGE_TALEBI.ALINAMADI;
    return (
        <Modal
            isOpen size="lg" title="Belge Talebi" altBaslik={t.ad} onClose={onClose}
            footer={
                <ModalFooter onCancel={onClose} cancelText="Kapat">
                    {duzenler && ACIK_TALEP.includes(t.durum) && <Button variant="secondary" onClick={() => ac('geriCek')}>Talebi Geri Çek</Button>}
                    {duzenler && (inceleniyor || sonuclandi) && <Button variant="secondary" onClick={() => ac('iade')}>Birime İade Et</Button>}
                    {duzenler && dosyaVar && kanitYeriVar(yerler) && <Button variant="secondary" leftIcon={<ShieldCheck size={16} />} onClick={() => setIslem('kanit')}>Kanıt Olarak Ekle</Button>}
                    {duzenler && t.durum === BELGE_TALEBI.BEKLENIYOR && <Button onClick={() => ac('duzenle')}>Düzenle</Button>}
                    {duzenler && inceleniyor && <Button onClick={() => ac('kabul')}>{alinamadi ? 'Nedeni Kabul Et' : 'Kabul Et'}</Button>}
                </ModalFooter>
            }
        >
            <div className="space-y-5">
                <DetailMetaGrid items={[
                    { label: 'Birim', value: [t.birim, t.kisi].filter(Boolean).join(', ') }, { label: 'Durum', value: <StatusBadge value={t.durum} size="sm" /> },
                    { label: 'Son Gün', value: `${formatDate(t.sonTarih)}${t.gecikti ? ' (gecikti)' : ''}` }, { label: 'İsteyen', value: kimNeZaman(t.isteyen, t.created_at) },
                ]} />
                <MetinBolumu baslik="Açıklama">{t.aciklama}</MetinBolumu>
                {t.durum === BELGE_TALEBI.BEKLENIYOR && t.iadeGerekcesi && <MetinBolumu baslik="İade Gerekçesi" alt={kimNeZaman(undefined, t.iadeTarihi)}>{t.iadeGerekcesi}</MetinBolumu>}
                {t.verilmemeNedeni && <MetinBolumu baslik="Birim Belgeyi Veremiyor" alt={kimNeZaman(t.gonderen ?? undefined, t.gonderimTarihi)}>{`${t.verilmemeNedeni}\n${t.gonderimNotu ?? ''}`}</MetinBolumu>}
                {!t.verilmemeNedeni && t.gonderimNotu && <MetinBolumu baslik="Birimin Açıklaması" alt={kimNeZaman(t.gonderen ?? undefined, t.gonderimTarihi)}>{t.gonderimNotu}</MetinBolumu>}
                <DosyaListesi baslik="Birimin Gönderdiği Dosyalar" dosyalar={t.dosyalar.map(d => ({ ad: d.ad, alt: kimNeZaman(d.yukleyen, d.tarih), indir: () => kanitApi.indir(d.id, d.ad), oku: () => kanitApi.oku(d.id) }))} />
                {t.kararVeren && <MetinBolumu baslik="Sonuç" alt={kimNeZaman(t.kararVeren, t.kararTarihi)}>{t.kararNotu || t.durum}</MetinBolumu>}
            </div>
        </Modal>
    );
}
