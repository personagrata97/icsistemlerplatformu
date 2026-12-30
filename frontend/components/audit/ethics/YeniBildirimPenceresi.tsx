'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { gunu, secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EK_SINIRI, ELLE_KAYIT_KAYNAKLARI, ETIK_UZANTILARI, etikApi, type ElleKayitSonucu, type OkunanEposta } from '@/lib/etik-api';
import { dosyaBoyutu } from '@/lib/format-utils';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import TakipKodu from './TakipKodu';
import { eksikler, yazin } from '@/lib/kapali';

/** Etik Hat dışından gelen bildirimin kaydı. E-posta dosyası bırakılırsa form ondan dolar. */
export default function YeniBildirimPenceresi({ onClose, onKaydedildi }: { onClose: () => void; onKaydedildi: () => void }) {
    const router = useRouter();
    const { showToast } = useToast();
    const konular = useSecenekler('ETIK_KONU');
    const [f, setF] = useState({ source: '', gelisTarihi: gunu(new Date()), type: '', description: '', name: '', email: '', phone: '', adiGecenler: '' });
    const [koduGonder, setKoduGonder] = useState(true);
    const [eposta, setEposta] = useState<File | null>(null);
    const [okunan, setOkunan] = useState<OkunanEposta | null>(null);
    const [ekler, setEkler] = useState<File[]>([]);
    const [bekliyor, setBekliyor] = useState(false);
    const [sonuc, setSonuc] = useState<ElleKayitSonucu | null>(null);
    const yaz = (alan: keyof typeof f) => (e: { target: { value: string } }) => setF(s => ({ ...s, [alan]: e.target.value }));

    const epostaSec = async (dosya: File | null) => {
        setEposta(dosya);
        setOkunan(null);
        if (!dosya) return;
        setBekliyor(true);
        try {
            const e = await etikApi.epostayiOku(dosya);
            setOkunan(e);
            setF(s => ({ ...s, description: e.metin, name: e.ad ?? '', email: e.eposta ?? '', gelisTarihi: e.tarih ?? s.gelisTarihi }));
        } catch (h) {
            showToast(getUserErrorMessage(h, 'E-posta dosyası okunamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const kapat = () => { if (sonuc) onKaydedildi(); onClose(); };
    const kaydet = async () => {
        setBekliyor(true);
        const { email, ...b } = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.trim() || undefined])) as Record<string, string | undefined>;
        try {
            setSonuc(await etikApi.elleKaydet({ ...b, email, koduGonder: String(!!email && koduGonder) }, f.source === 'E-posta' && okunan ? eposta : null, ekler));
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Bildirim kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (sonuc) {
        return (
            <Modal
                key="sonuc" isOpen onClose={kapat} title="Bildirim Kaydedildi" altBaslik={sonuc.recordNo ?? undefined} size="md" kaydedilmemis={false}
                footer={<ModalFooter onCancel={kapat} cancelText="Kapat" {...(sonuc.id && { submitText: 'Bildirimi Aç', onSubmit: () => router.push(`/audit/ethics/${sonuc.id}`) })} />}
            >
                <div className="space-y-4">
                    {sonuc.trackingCode
                        ? <TakipKodu kod={sonuc.trackingCode} aciklama="Kodu bildirim sahibine iletin. Bu pencere kapanınca bir daha gösterilmez." />
                        : <p className="text-sm text-slate-700">Takip kodu bildirim sahibinin e-posta adresine gönderildi.</p>}
                    {(sonuc.alinmayan.length > 0 || sonuc.saklanamadi) && (
                        <Alert variant="warning" title="Bazı dosyalar kaydedilmedi." description={sonuc.alinmayan.length ? <ul className="list-disc space-y-1 pl-4">{sonuc.alinmayan.map(a => <li key={a}>{a}</li>)}</ul> : 'Bildirimi açıp dosyaları Dosyalar sekmesinden ekleyin.'} />
                    )}
                    {!sonuc.id && <p className="text-sm text-slate-700">Bildirim yetkililere iletildi. İnceleme size verilirse Etik Bildirimler listenizde görünür.</p>}
                    {f.source === 'E-posta' && <Alert variant="warning" title="E-postayı kimseye iletmeyin." description="Gelen kutunuzdan ve Silinmiş Öğeler klasöründen silin." />}
                </div>
            </Modal>
        );
    }

    return (
        <Modal
            isOpen onClose={kapat} title="Yeni Bildirim" size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} onSubmit={kaydet} loading={bekliyor} disabled={okunan?.kayitli ? 'Bu e-posta daha önce kaydedilmiş.' : eksikler(!f.source && 'Geliş yolunu seçin.', !f.gelisTarihi && 'Geliş tarihini seçin.', !f.type && 'Konu seçin.', yazin(f.description, 'Bildirimin içeriğini', 20))} />}
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <CustomSelect label="Geliş Yolu" required placeholder="Geliş yolunu seçin" value={f.source} onChange={x => setF({ ...f, source: x as string })} options={secenekler(ELLE_KAYIT_KAYNAKLARI)} />
                    <DatePicker label="Geliş Tarihi" required value={f.gelisTarihi} onChange={gelisTarihi => setF({ ...f, gelisTarihi })} />
                </div>
                {f.source === 'E-posta' && (
                    <div className="space-y-2">
                        <FileUpload label="E-posta Dosyası" description="Outlook’tan kaydettiğiniz .msg ya da .eml dosyasını bırakın, form dolsun" accept=".msg,.eml" maxSizeMB={EK_SINIRI.kurum} multiple={false} onFileSelect={d => epostaSec(d?.[0] ?? null)} />
                        {okunan?.kayitli && <Alert variant="error" title="Bu e-posta daha önce kaydedilmiş." description="Yeniden kaydetmenize gerek yok." />}
                        {!!okunan?.ekler.length && <p className="text-xs text-slate-500">E-postanın ekleri de kaydedilir: {okunan.ekler.map(e => `${e.ad} (${dosyaBoyutu(e.boyut)})`).join(', ')}</p>}
                    </div>
                )}
                <CustomSelect label="Konu" required placeholder="Konu seçin" value={f.type} onChange={x => setF({ ...f, type: x as string })} options={secimler(konular)} />
                <FormTextarea label="Bildirimin İçeriği" required rows={7} maxLength={20000} helperText="Bildirim sahibinin anlattığını kendi yorumunuzu katmadan yazın. En az 20 karakter" value={f.description} onChange={yaz('description')} />
                <FormTextarea label="Bildirimde Adı Geçenler" rows={2} maxLength={1000} helperText="Adı geçen kişi etik yetkilisiyse bildirimi göremez" value={f.adiGecenler} onChange={yaz('adiGecenler')} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FormInput label="Bildirim Sahibi" maxLength={200} value={f.name} onChange={yaz('name')} />
                    <FormInput label="E-posta" type="email" maxLength={200} value={f.email} onChange={yaz('email')} />
                    <FormInput label="Telefon" type="tel" maxLength={50} value={f.phone} onChange={yaz('phone')} />
                </div>
                <p className="text-xs text-slate-500">Bildirim sahibi adını vermek istemiyorsa üç alanı da boş bırakın. E-posta dosyası da saklanmaz.</p>
                {f.email.trim() && <Checkbox checked={koduGonder} onChange={setKoduGonder} label="Takip kodunu bildirim sahibine e-postayla gönder" />}
                <FileUpload label="Ekler" accept={ETIK_UZANTILARI} maxSizeMB={EK_SINIRI.kurum} onFileSelect={d => setEkler(Array.from(d ?? []))} />
            </div>
        </Modal>
    );
}
