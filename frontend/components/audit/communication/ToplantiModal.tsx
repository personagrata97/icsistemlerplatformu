'use client';

import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { useToast } from '@/components/Toast';
import { auditApi, type DenetimToplantisi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler, yazin } from '@/lib/kapali';

export const TOPLANTI_TURLERI: Record<string, string> = { OPENING: 'Açılış Toplantısı', INTERIM: 'Ara Toplantı', CLOSING: 'Kapanış Toplantısı' };

/** Yerel saatle YYYY-AA-GGTSS:DD */
const yerelZaman = (t: Date): string => {
    return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Yeni toplantı için ertesi iş günü saat 10.00 */
const ilkZaman = (): Date => {
    const t = new Date();
    do t.setDate(t.getDate() + 1); while (t.getDay() % 6 === 0);
    t.setHours(10, 0, 0, 0);
    return t;
};
const SURELER = [30, 45, 60, 90, 120, 180, 240, 480];
const sureAdi = (dk: number) => (dk < 60 ? `${dk} dakika` : `${(dk / 60).toLocaleString('tr-TR')} saat`);

export default function ToplantiModal({ audit, toplanti, onerilen, eksik, onClose, onKaydedildi }: { audit: any; toplanti?: DenetimToplantisi; onerilen: string[]; eksik: string | null; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const zaman = yerelZaman(toplanti?.meetingDate ? new Date(toplanti.meetingDate) : ilkZaman());
    const [form, setForm] = useState({
        type: toplanti?.type ?? 'OPENING', title: toplanti?.title ?? TOPLANTI_TURLERI.OPENING, gun: zaman.slice(0, 10), saat: zaman.slice(11), dakika: toplanti?.dakika ?? 60, davetliler: toplanti ? toplanti.davetliler : onerilen, status: toplanti?.status ?? 'Planlandı',
        location: toplanti?.location ?? '', attendees: toplanti?.attendees ?? '', agenda: toplanti?.agenda ?? '', minutes: toplanti?.minutes ?? '',
    });
    const [bekliyor, setBekliyor] = useState(false);
    const gerceklesti = form.status === 'Gerçekleşti', planli = form.status === 'Planlandı', gecersizAdres = form.davetliler.find(a => !/^\S+@\S+\.\S+$/.test(a));
    const davet = planli && form.davetliler.length > 0, iptalGider = form.status === 'İptal Edildi' && toplanti?.status === 'Planlandı' && toplanti.davetliler.length > 0;
    /** Daveti ilgilendirmeyen değişiklikte katılımcılara yeniden e-posta gitmez. */
    const davetDegisti = !toplanti || toplanti.status !== 'Planlandı' || form.gun !== zaman.slice(0, 10) || form.saat !== zaman.slice(11) || form.dakika !== toplanti.dakika || form.title !== (toplanti.title ?? '') || form.location !== (toplanti.location ?? '') || form.agenda !== (toplanti.agenda ?? '') || form.davetliler.join() !== toplanti.davetliler.join();
    const yaz = (alan: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [alan]: e.target.value });

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { gun, saat, ...alanlar } = form;
            const veri = { ...alanlar, davetliler: planli ? alanlar.davetliler : undefined, meetingDate: new Date(`${gun}T${saat}`).toISOString() };
            if (toplanti) await auditApi.updateAuditMeeting(audit.id, toplanti.id, veri);
            else await auditApi.createAuditMeeting(audit.id, veri);
            showToast(`${toplanti ? 'Toplantı güncellendi.' : 'Toplantı eklendi.'}${davet ? ' Davet gönderiliyor.' : iptalGider ? ' İptal e-postası gönderiliyor.' : ''}`, 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Toplantı kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen size="lg" isBusy={bekliyor} onClose={onClose} title={toplanti ? 'Toplantıyı Düzenle' : 'Yeni Toplantı'} altBaslik={audit.title}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText={davet && davetDegisti ? 'Kaydet ve Davet Gönder' : 'Kaydet'} loading={bekliyor} disabled={eksikler(!form.gun && 'Tarih seçin.', !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.saat) && 'Saati 14:30 biçiminde yazın.', yazin(form.title, 'Toplantının başlığını'), gecersizAdres && 'Davetliler arasında hatalı yazılmış e-posta adresi var.', gerceklesti && yazin(form.minutes, 'Görüşülenleri ve kararları'))} />}
        >
            <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect
                        label="Tür" required value={form.type} options={Object.entries(TOPLANTI_TURLERI).map(([value, label]) => ({ value, label }))}
                        onChange={v => setForm({ ...form, type: v as string, title: form.title === TOPLANTI_TURLERI[form.type] ? TOPLANTI_TURLERI[v as string] : form.title })}
                    />
                    <CustomSelect label="Durum" required value={form.status} options={['Planlandı', 'Gerçekleşti', 'İptal Edildi'].map(v => ({ value: v, label: v }))} onChange={v => setForm({ ...form, status: v as string })} />
                    <DatePicker label="Tarih" required value={form.gun} onChange={v => setForm({ ...form, gun: v })} />
                    <FormInput label="Saat" required inputMode="numeric" maxLength={5} placeholder="14:30" value={form.saat} onChange={yaz('saat')} />
                    <CustomSelect label="Süre" required value={String(form.dakika)} options={[...new Set([...SURELER, form.dakika])].sort((a, b) => a - b).map(d => ({ value: String(d), label: sureAdi(d) }))} onChange={v => setForm({ ...form, dakika: Number(v) })} />
                    <FormInput label="Yer" maxLength={300} placeholder="Toplantı salonu ya da çevrim içi" value={form.location} onChange={yaz('location')} />
                    <div className="sm:col-span-2"><FormInput label="Başlık" required maxLength={300} value={form.title} onChange={yaz('title')} /></div>
                </div>
                {planli && (
                    <div className="space-y-1.5">
                        <CustomSelect
                            label="Davetliler" isMulti isCreatable placeholder="Davet gönderilmesin" value={form.davetliler} onChange={v => setForm({ ...form, davetliler: [v].flat().map(a => a.trim()) })}
                            options={[...new Set([...onerilen, ...form.davetliler])].map(a => ({ value: a, label: a }))}
                        />
                        <p className={gecersizAdres ? 'text-xs text-rose-600' : 'text-xs text-slate-500'}>{gecersizAdres ? `${gecersizAdres} geçerli bir e-posta adresi değil.` : `Takvimlerine toplantı daveti gider.${eksik ? ` ${eksik}` : ''}`}</p>
                    </div>
                )}
                {iptalGider && <p className="text-xs text-slate-500">Davetlilere iptal e-postası gönderilir ve toplantı takvimlerinden kalkar.</p>}
                {gerceklesti && <FormTextarea label="Katılanlar" rows={2} maxLength={4000} value={form.attendees} onChange={yaz('attendees')} />}
                <FormTextarea label="Gündem" rows={3} maxLength={4000} value={form.agenda} onChange={yaz('agenda')} />
                {(gerceklesti || form.minutes) && <FormTextarea label="Görüşülenler ve Kararlar" required={gerceklesti} rows={6} maxLength={20000} value={form.minutes} onChange={yaz('minutes')} />}
            </div>
        </Modal>
    );
}
