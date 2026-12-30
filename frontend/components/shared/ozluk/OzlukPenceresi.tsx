'use client';

import { useState } from 'react';
import BirimSecimi from '@/components/shared/BirimSecimi';
import KadroUnvani from '@/components/shared/KadroUnvani';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormField from '@/components/ui/FormField';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { BELGE_TURLERI } from '@/lib/egitim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { EkipModulu } from '@/lib/ekip-api';
import { DERECELER, GECICI_GOREV, GOREV_TURLERI, type OzlukKaydi, type OzlukTuru } from '@/lib/ozluk-api';

type Tip = 'metin' | 'sayi' | 'tarih' | 'secim' | 'uzun' | 'onay' | 'unvan' | 'birim';
interface AlanTanimi { ad: string; etiket: string; tip: Tip; zorunlu?: boolean; genis?: boolean; secenekler?: string[] }

/** Eğitimin talep ve katılım akışı olduğu için kendi penceresi vardır. */
export type KisiselTur = Exclude<OzlukTuru, 'egitimler'>;

const PENCERE: Record<KisiselTur, { yeni: string; duzenle: string; alanlar: AlanTanimi[] }> = {
    sertifikalar: { yeni: 'Yeni Sertifika', duzenle: 'Sertifikayı Düzenle', alanlar: [
        { ad: 'name', etiket: 'Sertifika Adı', tip: 'metin', zorunlu: true, genis: true },
        { ad: 'provider', etiket: 'Veren Kurum', tip: 'metin' }, { ad: 'date', etiket: 'Alındığı Tarih', tip: 'tarih' },
    ] },
    deneyimler: { yeni: 'Yeni Deneyim', duzenle: 'Deneyimi Düzenle', alanlar: [
        { ad: 'companyName', etiket: 'Kurum', tip: 'metin', zorunlu: true, genis: true },
        { ad: 'position', etiket: 'Görev', tip: 'metin', zorunlu: true }, { ad: 'department', etiket: 'Birim', tip: 'metin' },
        { ad: 'startDate', etiket: 'Başlangıç Tarihi', tip: 'tarih', zorunlu: true }, { ad: 'endDate', etiket: 'Bitiş Tarihi', tip: 'tarih' },
        { ad: 'isCurrent', etiket: 'Bu görev sürüyor', tip: 'onay', genis: true }, { ad: 'description', etiket: 'Açıklama', tip: 'uzun', genis: true },
    ] },
    ogrenimler: { yeni: 'Yeni Öğrenim', duzenle: 'Öğrenimi Düzenle', alanlar: [
        { ad: 'schoolName', etiket: 'Okul', tip: 'metin', zorunlu: true, genis: true },
        { ad: 'faculty', etiket: 'Fakülte', tip: 'metin' }, { ad: 'department', etiket: 'Bölüm', tip: 'metin', zorunlu: true },
        { ad: 'degree', etiket: 'Derece', tip: 'secim', zorunlu: true, secenekler: DERECELER }, { ad: 'graduationYear', etiket: 'Mezuniyet Yılı', tip: 'sayi' },
    ] },
    gorevler: { yeni: 'Yeni Görev Değişikliği', duzenle: 'Görev Değişikliğini Düzenle', alanlar: [
        { ad: 'type', etiket: 'Tür', tip: 'secim', zorunlu: true, genis: true, secenekler: GOREV_TURLERI },
        { ad: 'title', etiket: 'Ünvan', tip: 'unvan', zorunlu: true }, { ad: 'department', etiket: 'Birim', tip: 'birim' },
        { ad: 'previousDepartment', etiket: 'Önceki Birim', tip: 'birim', genis: true },
        { ad: 'promotionDate', etiket: 'Başlangıç Tarihi', tip: 'tarih', zorunlu: true }, { ad: 'endDate', etiket: 'Bitiş Tarihi', tip: 'tarih' },
        { ad: 'notes', etiket: 'Not', tip: 'uzun', genis: true },
    ] },
};
const gun = (d: unknown) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '');

interface OzlukPenceresiProps<T extends KisiselTur> { tur: T; kayit?: OzlukKaydi[T]; kisi?: string; modul?: EkipModulu; kaydet: (veri: object, belge?: File) => Promise<unknown>; onKapat: () => void }

/** Özlük kayıtlarının tek giriş penceresi */
export default function OzlukPenceresi<T extends KisiselTur>({ tur, kayit, kisi, modul = 'audit', kaydet, onKapat }: OzlukPenceresiProps<T>) {
    const { showToast } = useToast();
    const { yeni, duzenle, alanlar } = PENCERE[tur];
    const [form, setForm] = useState<Record<string, any>>(() => Object.fromEntries(alanlar.map(a => {
        const deger = (kayit as any)?.[a.ad];
        return [a.ad, a.tip === 'onay' ? !!deger : a.tip === 'tarih' ? gun(deger) : String(deger ?? '')];
    })));
    const [belge, setBelge] = useState<File>();
    const eskiBelge = (kayit as { belge?: { ad: string } | null } | undefined)?.belge;
    const [mesgul, setMesgul] = useState(false);
    const yaz = (ad: string, deger: string | boolean) => setForm(f => {
        const yeniForm = { ...f, [ad]: deger };
        if (ad === 'startDate' && f.endDate && f.endDate < deger) yeniForm.endDate = deger;
        if (ad === 'promotionDate' && f.endDate && f.endDate < deger) yeniForm.endDate = deger;
        if (ad === 'type' && deger !== 'Atama') yeniForm.previousDepartment = '';
        // Bitiş tarihi süren görevde ve kalıcı atamada olmaz.
        if ((ad === 'isCurrent' && deger) || (ad === 'type' && deger !== GECICI_GOREV)) yeniForm.endDate = '';
        return yeniForm;
    });
    const bitissiz = form.isCurrent || (tur === 'gorevler' && form.type !== GECICI_GOREV);
    // Kişinin hangi birimde çalıştığı, sonradan o birimi denetleyip denetleyemeyeceğini belirler.
    const gorunen = alanlar.filter(a => a.ad !== 'previousDepartment' || form.type === 'Atama');
    const zorunlu = (a: AlanTanimi) => a.zorunlu || (a.tip === 'birim' && a.ad === 'department' && !!form.type && form.type !== 'Terfi') || (a.ad === 'endDate' && !bitissiz);
    const bosAlanlar = gorunen.filter(a => zorunlu(a) && !String(form[a.ad]).trim()).map(a => a.etiket);
    const eksik = bosAlanlar.length > 0 && `Şu alanları doldurun: ${bosAlanlar.join(', ')}`;

    const gonder = async () => {
        setMesgul(true);
        try {
            await kaydet(form, belge);
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={kayit ? duzenle : yeni} altBaslik={kisi}
            footer={<ModalFooter onCancel={onKapat} onSubmit={gonder} submitText="Kaydet" loading={mesgul} disabled={eksik} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {gorunen.map(a => {
                    const deger = form[a.ad];
                    return (
                        <div key={a.ad} className={a.genis ? 'sm:col-span-2' : undefined}>
                            {a.tip === 'tarih' ? <FormField label={a.etiket} required={zorunlu(a)}><DatePicker value={deger} disabled={a.ad === 'endDate' && bitissiz} onChange={v => yaz(a.ad, v)} /></FormField>
                                : a.tip === 'secim' ? <CustomSelect label={a.etiket} required={a.zorunlu} value={deger} onChange={v => yaz(a.ad, String(v))} options={a.secenekler!.map(s => ({ value: s, label: s }))} placeholder="Seçin" />
                                    : a.tip === 'unvan' ? <KadroUnvani modul={modul} label={a.etiket} required value={deger} onChange={v => yaz(a.ad, v)} />
                                    : a.tip === 'birim' ? <BirimSecimi label={a.etiket} required={zorunlu(a)} value={deger} onChange={v => yaz(a.ad, v)} />
                                    : a.tip === 'onay' ? <Checkbox checked={deger} onChange={v => yaz(a.ad, v)} label={a.etiket} />
                                        : a.tip === 'uzun' ? <FormTextarea label={a.etiket} rows={3} value={deger} onChange={e => yaz(a.ad, e.target.value)} />
                                            : <FormInput label={a.etiket} required={a.zorunlu} type={a.tip === 'sayi' ? 'number' : 'text'} min={a.tip === 'sayi' ? 1 : undefined} value={deger} onChange={e => yaz(a.ad, e.target.value)} />}
                        </div>
                    );
                })}
                {tur === 'sertifikalar' && (
                    <div className="sm:col-span-2">
                        <FileUpload label="Sertifika Belgesi" accept={BELGE_TURLERI} maxSizeMB={10} multiple={false} onFileSelect={d => setBelge(d?.[0])} />
                        {eskiBelge && !belge && <p className="mt-1 text-xs text-slate-500">Yüklü belge: {eskiBelge.ad}. Yeni dosya seçerseniz onun yerine geçer.</p>}
                    </div>
                )}
            </div>
        </Modal>
    );
}
