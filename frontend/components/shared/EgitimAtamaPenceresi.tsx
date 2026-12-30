'use client';

import { useEffect, useRef, useState } from 'react';
import { IzinListesi, IzinSatiri } from '@/components/shared/IzinAyrintisi';
import UcretAlani, { ucretEksik, ucretMetni } from '@/components/shared/ozluk/UcretAlani';
import KisiSecimi from '@/components/shared/KisiSecimi';
import { useToast } from '@/components/Toast';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { egitimBitti } from '@/lib/egitim-api';
import { ekipApi, type EgitimAtamasi, type EgitimCakismasi, type EkipEgitimi, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { takvimApi } from '@/lib/takvim-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Bir ya da birden çok kişiye eğitim atama */
export default function EgitimAtamaPenceresi({ modul, egitim, onKapat, onKaydedildi }: { modul: EkipModulu; egitim?: EkipEgitimi; onKapat: () => void; onKaydedildi: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const [ucret, setUcret] = useState(ucretMetni(egitim?.ucret ?? egitim?.tahminiUcret));
    const [form, setForm] = useState<Omit<EgitimAtamasi, 'ucret'>>({
        name: egitim?.name ?? '', provider: egitim?.provider ?? '', startDate: egitim?.startDate.slice(0, 10) ?? '', endDate: egitim?.endDate.slice(0, 10) ?? '', hours: String(egitim?.hours ?? ''),
        katilimcilar: egitim?.katilimcilar.map(k => k.id) ?? [],
    });
    const [mesgul, setMesgul] = useState(false);
    const [cakismalar, setCakismalar] = useState<EgitimCakismasi[]>([]);
    const bitti = egitimBitti(form.endDate);
    const saatYazildi = useRef(!!egitim);
    const yaz = (alan: Partial<typeof form>) => setForm(f => ({ ...f, ...alan }));

    // Süre elle yazılana kadar tarih aralığındaki iş günlerinden önerilir.
    useEffect(() => {
        if (saatYazildi.current || !form.startDate || !form.endDate || form.endDate < form.startDate) return;
        let acik = true;
        takvimApi.isGunu(form.startDate, form.endDate).then(gun => { if (acik && gun && !saatYazildi.current) yaz({ hours: String(gun * 8) }); }).catch(() => undefined);
        return () => { acik = false; };
    }, [form.startDate, form.endDate]);

    // Kişinin izninin ya da denetiminin üstüne bilmeden eğitim konmasın.
    const secilenler = form.katilimcilar.join(',');
    useEffect(() => {
        if (!secilenler || !form.startDate || !form.endDate || form.endDate < form.startDate) { setCakismalar([]); return; }
        let acik = true;
        ekipApi.egitimCakismalari(modul, { katilimcilar: secilenler.split(','), startDate: form.startDate, endDate: form.endDate, haric: egitim?.id }).then(c => { if (acik) setCakismalar(c); }).catch(e => { if (acik) showToast(getUserErrorMessage(e, 'Çakışmalar okunamadı.'), 'error'); });
        return () => { acik = false; };
    }, [modul, secilenler, form.startDate, form.endDate, egitim?.id, showToast]);

    const kaydet = async () => {
        setMesgul(true);
        try {
            await ekipApi.egitimKaydet(modul, { ...form, ucret: ucret! }, egitim?.id);
            showToast(egitim ? 'Eğitim kaydedildi.' : 'Eğitim atandı.', 'success');
            onKapat();
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Eğitim kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title={egitim ? 'Eğitimi Düzenle' : 'Eğitim Ata'}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} submitText={egitim ? 'Kaydet' : 'Ata'} loading={mesgul} disabled={eksikler(yazin(form.name, 'Eğitimin adını'), !form.startDate && 'Başlangıç tarihini seçin.', !form.endDate && 'Bitiş tarihini seçin.', !Number(form.hours) && 'Süreyi saat olarak yazın.', ucretEksik(ucret), !form.katilimcilar.length && 'En az bir katılımcı seçin.')} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2"><FormInput label="Eğitim Adı" required value={form.name} onChange={e => yaz({ name: e.target.value })} /></div>
                <div className="sm:col-span-2"><FormInput label="Eğitimi Veren Kurum" value={form.provider} onChange={e => yaz({ provider: e.target.value })} /></div>
                <DatePicker label="Başlangıç Tarihi" required value={form.startDate} onChange={v => yaz({ startDate: v, ...((!form.endDate || form.endDate < v) && { endDate: v }) })} />
                <DatePicker label="Bitiş Tarihi" required value={form.endDate} onChange={v => yaz({ endDate: v })} />
                <FormInput label="Süre (Saat)" required type="number" min={1} value={form.hours} onChange={e => { saatYazildi.current = true; yaz({ hours: e.target.value }); }} />
                <div className="sm:col-span-2"><UcretAlani soru={bitti ? 'Şirket ücret ödedi mi?' : 'Şirket ücret ödeyecek mi?'} etiket={bitti ? 'Ödenen Toplam Ücret' : 'Tahmini Toplam Ücret'} aciklama="Bütün katılımcılar için, KDV dahil. Yol ve konaklama bu tutara girmez." deger={ucret} onDegis={setUcret} /></div>
                <div className="sm:col-span-2"><KisiSecimi modul={modul} label="Katılımcılar" required coklu value={form.katilimcilar} onChange={v => yaz({ katilimcilar: v as string[] })} placeholder="Katılımcı seçin" /></div>
                {cakismalar.length > 0 && (
                    <div className="sm:col-span-2">
                        <IzinListesi baslik="Bu tarihlerde izni ya da işi olanlar" bos={null}>{cakismalar.map((c, n) => <IzinSatiri key={n} ad={`${c.kisi}: ${c.ad}`} ilk={c.ilk} son={c.son} ek={c.tur === 'EGITIM' ? 'eğitim' : undefined} />)}</IzinListesi>
                    </div>
                )}
            </div>
        </Modal>
    );
}
