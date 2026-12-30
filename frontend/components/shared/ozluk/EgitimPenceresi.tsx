'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import UcretAlani, { ucretEksik, ucretMetni } from '@/components/shared/ozluk/UcretAlani';
import { useAuth } from '@/context/AuthContext';
import { BELGE_TURLERI, EGITIM, egitimApi, egitimBitti, type EgitimGirisi } from '@/lib/egitim-api';
import { EKIP_YONETICISI, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { Egitim } from '@/lib/ozluk-api';
import { eksikler, yazin } from '@/lib/kapali';

const SONUC: Record<string, string> = { [EGITIM.ONAYDA]: 'Eğitim talebiniz yöneticinize gönderildi.', [EGITIM.KATILIM]: 'Katılımınız yöneticinizin onayına gönderildi.' };

/** Gidilecek eğitimin talebi ya da gidilmiş eğitimin bildirimi. Hangisi olduğunu bitiş tarihi belirler. */
export default function EgitimPenceresi({ kisi, kisiAdi, modul, egitim, onKapat, onKaydedildi }: { kisi: string; kisiAdi?: string; modul?: EkipModulu; egitim?: Egitim; onKapat: () => void; onKaydedildi: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const kendisi = kisi === 'ben';
    const [ucret, setUcret] = useState(ucretMetni(egitim?.ucret ?? egitim?.tahminiUcret));
    const [form, setForm] = useState<Omit<EgitimGirisi, 'ucret'>>({ name: egitim?.name ?? '', provider: egitim?.provider ?? '', startDate: egitim?.startDate.slice(0, 10) ?? '', endDate: egitim?.endDate.slice(0, 10) ?? '', hours: String(egitim?.hours ?? ''), aciklama: egitim?.description ?? '' });
    const [belge, setBelge] = useState<File>();
    const [mesgul, setMesgul] = useState(false);
    const yaz = (alan: Partial<typeof form>) => setForm(f => ({ ...f, ...alan }));
    const bitti = egitimBitti(form.endDate), belgeli = !!belge || !!egitim?.belge, nedenGerekli = kendisi && bitti && !belgeli, odendi = bitti || egitim?.status === EGITIM.IPTAL;
    const eksik = eksikler(
        yazin(form.name, 'Eğitimin adını'), !form.startDate && 'Başlangıç tarihini seçin.', !form.endDate && 'Bitiş tarihini seçin.', !Number(form.hours) && 'Süreyi saat olarak yazın.',
        nedenGerekli && form.aciklama.trim().length < 20 && 'Katılım belgesini yükleyin ya da neden belge olmadığını yazın (en az 20 karakter).',
        ucretEksik(ucret),
    );

    const kaydet = async () => {
        setMesgul(true);
        try {
            const { status } = await egitimApi.kaydet(kisi, { ...form, ucret: ucret!, aciklama: bitti && !belgeli ? form.aciklama.trim() : '' }, bitti ? belge : undefined, egitim?.id);
            showToast((kendisi && SONUC[status]) || 'Eğitim kaydedildi.', 'success');
            onKapat();
            await onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Eğitim kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={egitim ? 'Eğitimi Düzenle' : 'Yeni Eğitim'} altBaslik={kisiAdi}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} submitText={kendisi && !Object.values(EKIP_YONETICISI).some(y => yetkili(y)) ? 'Onaya Gönder' : 'Kaydet'} loading={mesgul} disabled={eksik} />}
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2"><FormInput label="Eğitim Adı" required maxLength={200} value={form.name} onChange={e => yaz({ name: e.target.value })} /></div>
                <div className="sm:col-span-2"><FormInput label="Eğitimi Veren Kurum" maxLength={200} value={form.provider} onChange={e => yaz({ provider: e.target.value })} /></div>
                <DatePicker label="Başlangıç Tarihi" required value={form.startDate} onChange={v => yaz({ startDate: v, ...((!form.endDate || form.endDate < v) && { endDate: v }) })} />
                <DatePicker label="Bitiş Tarihi" required value={form.endDate} onChange={v => yaz({ endDate: v })} />
                <FormInput label="Süre (Saat)" required type="number" min={1} value={form.hours} onChange={e => yaz({ hours: e.target.value })} />
                <div className="sm:col-span-2"><UcretAlani soru={odendi ? 'Şirket ücret ödedi mi?' : 'Şirket ücret ödeyecek mi?'} etiket={odendi ? 'Ödenen Ücret' : 'Tahmini Ücret'} deger={ucret} onDegis={setUcret} /></div>
                {bitti && (
                    <div className="space-y-4 sm:col-span-2">
                        <div>
                            <FileUpload label="Katılım Belgesi" accept={BELGE_TURLERI} maxSizeMB={10} multiple={false} onFileSelect={d => setBelge(d?.[0])} />
                            {egitim?.belge && !belge && <p className="mt-1 text-xs text-slate-500">Yüklü belge: {egitim.belge.ad}. Yeni dosya seçerseniz onun yerine geçer.</p>}
                        </div>
                        {nedenGerekli && <FormTextarea label="Belge Yoksa Nedeni" rows={2} maxLength={1000} helperText="En az 20 karakter" value={form.aciklama} onChange={e => yaz({ aciklama: e.target.value })} />}
                    </div>
                )}
            </div>
        </Modal>
    );
}
