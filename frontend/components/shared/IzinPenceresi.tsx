'use client';

import { useEffect, useState } from 'react';
import { IzinListesi, isSatirlari } from '@/components/shared/IzinAyrintisi';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormField from '@/components/ui/FormField';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { izinApi, type Izin, type IzinGirisi, type IzinModulu, type IzinOnizleme } from '@/lib/izin-api';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import { eksikler } from '@/lib/kapali';

interface IzinPenceresiProps {
    /** Düzenlenen izin; yeni kayıtta verilmez */
    izin?: Izin;
    /** İznin sahibi, yönetici başkası adına giriyorsa */
    kisi?: string;
    /** Kişi kendisi için istiyorsa talebin açıldığı modül, yönetici giriyorsa boş */
    talep?: IzinModulu;
    vekiller: { id: string; displayName: string; title?: string | null }[];
    kaydet: (izin: IzinGirisi) => Promise<unknown>;
    onKapat: () => void;
}

/** İzin girişinin tek penceresi: talep, yöneticinin kaydı ve düzenleme */
export default function IzinPenceresi({ izin, kisi, talep, vekiller, kaydet, onKapat }: IzinPenceresiProps) {
    const { showToast } = useToast();
    const [form, setForm] = useState<IzinGirisi>({
        type: izin?.type ?? '', startDate: izin?.startDate.slice(0, 10) ?? '', endDate: izin?.endDate.slice(0, 10) ?? '', proxyUserId: izin?.proxyUser?.id ?? '', description: izin?.description ?? '',
    });
    const turler = useSecenekler('IZIN_TURU');
    const [mesgul, setMesgul] = useState(false);
    const [onizleme, setOnizleme] = useState<IzinOnizleme | { hata: string } | null>(null);
    const { startDate, endDate } = form;
    useEffect(() => {
        setOnizleme(null);
        if (!talep || !startDate || !endDate) return;
        let guncel = true;
        izinApi.onizle(talep, startDate, endDate).then(o => guncel && setOnizleme(o)).catch(e => guncel && setOnizleme({ hata: getUserErrorMessage(e, 'Tarihler denetlenemedi.') }));
        return () => { guncel = false; };
    }, [talep, startDate, endDate]);
    const hata = onizleme && 'hata' in onizleme ? onizleme.hata : null, sonuc = onizleme && !('hata' in onizleme) ? onizleme : null;
    const yaz = (alan: Partial<IzinGirisi>) => setForm(f => ({ ...f, ...alan }));

    const gonder = async () => {
        setMesgul(true);
        try {
            await kaydet({ ...form, proxyUserId: form.proxyUserId || undefined, description: form.description?.trim() || undefined });
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İzin kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={izin ? 'İzni Düzenle' : talep ? 'İzin Talebi' : 'Yeni İzin'} altBaslik={kisi}
            footer={<ModalFooter onCancel={onKapat} onSubmit={gonder} submitText={talep ? 'Gönder' : 'Kaydet'} loading={mesgul} disabled={eksikler(!form.type && 'İzin türünü seçin.', !form.startDate && 'Başlangıç tarihini seçin.', !form.endDate && 'Bitiş tarihini seçin.', hata)} />}
        >
            <div className="space-y-4">
                <CustomSelect label="İzin Türü" required value={form.type} onChange={v => yaz({ type: String(v) })} options={secimler(turler, izin?.type)} placeholder="Tür seçin" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField label="Başlangıç Tarihi" required><DatePicker value={form.startDate} onChange={v => yaz({ startDate: v, ...(form.endDate && form.endDate < v && { endDate: v }) })} /></FormField>
                    <FormField label="Bitiş Tarihi" required><DatePicker value={form.endDate} onChange={v => yaz({ endDate: v })} /></FormField>
                </div>
                {talep && (
                    <div className="space-y-3 rounded-lg bg-slate-50 p-3">
                        {hata ? <p className="text-xs font-medium text-red-700">{hata}</p> : !sonuc ? <p className="text-xs text-slate-500">Tarihleri seçince izninizin kaç iş günü tuttuğu ve o günlerdeki işleriniz burada görünür.</p> : (
                            <>
                                <p className="text-xs text-slate-700"><b>{sonuc.isGunu} iş günü.</b> {sonuc.onaylayanlar.length ? `Talebinizi ${sonuc.onaylayanlar.join(' ya da ')} onaylar.` : 'Onaylayacak başka yönetici olmadığı için izin doğrudan kaydedilir.'}</p>
                                <IzinListesi baslik="Bu tarihlerdeki işleriniz" bos={sonuc.isler.length ? null : 'Göreviniz ya da eğitiminiz yok'}>{isSatirlari(sonuc.isler)}</IzinListesi>
                            </>
                        )}
                    </div>
                )}
                <CustomSelect
                    label="Vekil" value={form.proxyUserId ?? ''} onChange={v => yaz({ proxyUserId: String(v) })}
                    options={[{ value: '', label: 'Vekil yok' }, ...vekiller.map(k => ({ value: k.id, label: k.displayName, subtitle: k.title ?? undefined }))]}
                />
                <FormTextarea label="Açıklama" rows={2} maxLength={1000} value={form.description} onChange={e => yaz({ description: e.target.value })} />
            </div>
        </Modal>
    );
}
