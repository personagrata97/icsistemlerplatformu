'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { listeApi, type ListeDetayi, type Secenek } from '@/lib/listeler-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Bir seçim listesine seçenek ekleme ve düzenleme */
export default function SecenekPenceresi({ liste, secenek: s, ad, onClose, onKaydedildi }: { liste: ListeDetayi; secenek?: Secenek; ad?: string; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [form, setForm] = useState({ ad: s?.ad ?? ad ?? '', aciklama: s?.aciklama ?? '', ozellik: s?.ozellik ?? '', kisaltma: '' });
    const [suruyor, setSuruyor] = useState(false);
    const yaz = (alan: Partial<typeof form>) => setForm(f => ({ ...f, ...alan }));
    const yeniAd = form.ad.trim(), kisaltmaGerekli = liste.kod === 'DENETIM_TURU' && !s, ozellikler = Object.entries(liste.ozellikler);
    const kaydet = async () => {
        setSuruyor(true);
        try {
            const { degisen } = await listeApi.kaydet(liste.kod, s?.id ?? null, { ad: yeniAd, aciklama: form.aciklama.trim() || undefined, ozellik: form.ozellik || undefined, kisaltma: kisaltmaGerekli ? form.kisaltma.trim() : undefined });
            showToast(!s ? 'Seçenek eklendi.' : degisen ? `Seçenek güncellendi, ad ${degisen.toLocaleString('tr-TR')} kayıtta da değişti.` : 'Seçenek güncellendi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Seçenek kaydedilemedi.'), 'error');
            setSuruyor(false);
        }
    };
    return (
        <Modal
            isOpen size="md" onClose={onClose} title={s ? 'Seçeneği Düzenle' : 'Yeni Seçenek'} altBaslik={s ? s.ad : liste.ad} isBusy={suruyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={suruyor} disabled={eksikler(yazin(yeniAd, 'Adını', 2), kisaltmaGerekli && yazin(form.kisaltma, 'Numara kısaltmasını', 2))} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                <FormInput label="Ad" required maxLength={100} value={form.ad} onChange={e => yaz({ ad: e.target.value })} helperText={s && s.kayit > 0 && yeniAd !== s.ad ? `Bu seçeneği taşıyan ${s.kayit.toLocaleString('tr-TR')} kayıtta da değişir.` : undefined} />
                {kisaltmaGerekli && <FormInput label="Numara Kısaltması" required maxLength={5} value={form.kisaltma} onChange={e => yaz({ kisaltma: e.target.value.toLocaleUpperCase('tr-TR') })} helperText={`Denetim numarası ${form.kisaltma.trim() || 'ABC'}-${new Date().getFullYear()}-01 biçiminde başlar.`} />}
                <FormInput label="Açıklama" maxLength={200} value={form.aciklama} onChange={e => yaz({ aciklama: e.target.value })} helperText="Seçim kutusunda adın altında görünür." />
                {ozellikler.length > 0 && (
                    <div>
                        <CustomSelect label="Sistemdeki Etkisi" value={form.ozellik} onChange={v => yaz({ ozellik: String(v) })} options={[{ value: '', label: 'Yok' }, ...ozellikler.map(([value, o]) => ({ value, label: o.ad, subtitle: o.aciklama }))]} />
                        {form.ozellik && <p className="mt-1.5 text-xs text-slate-500">{liste.ozellikler[form.ozellik]?.aciklama}</p>}
                    </div>
                )}
            </div>
        </Modal>
    );
}
