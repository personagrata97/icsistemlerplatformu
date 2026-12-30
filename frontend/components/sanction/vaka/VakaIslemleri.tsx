'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { gunu } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { KARAR_ADI, vakaApi, type FormTanimi, type VakaDetayi, type VakaIslemi, type VakaKarari } from '@/lib/vaka-api';
import { eksikler, yazin } from '@/lib/kapali';

const BASARILI: Record<VakaIslemi, string> = {
    BILGI_DUZENLE: 'Bilgiler güncellendi.', ONER: 'Öneriniz karar verecek yetkiliye iletildi.', ONERIYI_GERI_CEK: 'Öneri geri çekildi.', IADE_ET: 'Vaka incelemeye iade edildi.', KARAR_VER: 'Karar kaydedildi.', TAMAMLA: 'Bildirim dosyası tamamlandı.',
    DUZELTMEYE_AL: 'Bildirim dosyası yeniden düzenlenebilir.', KARARI_GERI_AL: 'Karar geri alındı, vaka yeniden inceleniyor.', BILDIRIMI_KAYDET: 'Bildirim kaydedildi.', BILDIRIMI_DUZELT: 'Bildirim bilgileri düzeltildi.', EK_BILDIRIM: 'Ek bildirim için yeni vaka açıldı.', YENIDEN_AC: 'Vaka yeniden açıldı.',
};
const ACIKLAMA: Partial<Record<VakaIslemi, string>> = {
    IADE_ET: 'Vaka inceleyen kişiye döner. Gerekçenizi vakanın notlarında görür.',
    KARARI_GERI_AL: 'Vaka yeniden incelemeye döner. Hazırlanan bildirim dosyası silinmez, yeniden bildirim kararı verilirse kaldığı yerden sürer.',
    EK_BILDIRIM: 'Gönderilen bildirim değişmez. Yeni bilgi için bu vakaya bağlı yeni bir vaka açılır. Vaka incelenip onaylanınca ek bildirim olarak gönderilir.',
    YENIDEN_AC: 'Vaka incelemeye döner ve bildirim süresi bugünden yeniden başlar.',
};
type Pencere = { v: VakaDetayi } & Pick<AkisPenceresi<VakaIslemi, VakaDetayi>, 'bekliyor' | 'kapat' | 'calistir'>;

/** Vakada yapılabilecek işlemler. Kaydedilmemiş bildirim dosyası, tamamlanmadan önce kaydedilir. */
export default function VakaIslemleri({ vaka: v, dosyayiKaydet, onDegisti }: { vaka: VakaDetayi; dosyayiKaydet: () => Promise<void>; onDegisti: () => void }) {
    const router = useRouter();
    const yeniVaka = useRef<string | null>(null);
    return (
        <AkisIslemleri<VakaIslemi, VakaDetayi>
            kayit={`${v.no} ${v.konu}`} surum={JSON.stringify([v.id, v.updated_at, v.islemler])} oku={async () => v} basarili={BASARILI} silmeAciklamasi=""
            uygula={async (islem, not) => {
                if (islem === 'TAMAMLA') await dosyayiKaydet();
                const { id } = await vakaApi.islem(v.id, islem, not);
                yeniVaka.current = islem === 'EK_BILDIRIM' ? id : null;
            }}
            onDegisti={() => (yeniVaka.current ? router.push(`/sanction/cases/${yeniVaka.current}`) : onDegisti())}
            aciklama={islem => ACIKLAMA[islem]}
            pencere={({ secilen, ...p }) => {
                switch (secilen.pencere) {
                    case 'ONERI': return <OneriPenceresi v={v} {...p} />;
                    case 'KARAR': return <KararPenceresi v={v} {...p} />;
                    case 'BILDIRIM': return <BildirimPenceresi v={v} {...p} />;
                    case 'DUZELTME': return <BildirimPenceresi duzeltme v={v} {...p} />;
                    default: return <BilgiPenceresi v={v} {...p} />;
                }
            }}
        />
    );
}

function TipSecimi({ value, onChange }: { value: string[]; onChange: (tipler: string[]) => void }) {
    const { showToast } = useToast();
    const [tipler, setTipler] = useState<FormTanimi['tipler']>([]);
    useEffect(() => { vakaApi.formTanimi().then(t => setTipler(t.tipler)).catch(e => showToast(getUserErrorMessage(e, 'Şüpheli işlem tipleri okunamadı.'), 'error')); }, [showToast]);
    return <CustomSelect label="Şüpheli İşlem Tipleri" isMulti showSearch placeholder="Olaya uyan tipleri seçin" value={value} onChange={x => onChange(x as string[])} options={tipler.map(t => ({ value: t.kod, label: `${t.kod} ${t.ad}`, subtitle: t.grup }))} />;
}

const kararSecenekleri = [
    { value: 'BILDIRILSIN', label: KARAR_ADI.BILDIRILSIN, description: 'Bildirim dosyası hazırlanır.' },
    { value: 'BILDIRILMESIN', label: KARAR_ADI.BILDIRILMESIN, description: 'Vaka gerekçesiyle kapanır, saklanır ve gerekirse yeniden açılır.' },
];

function OneriPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const [o, setO] = useState({ oneri: '' as VakaKarari | '', supheTarihi: gunu(v.supheTarihi ?? v.created_at), tipler: v.tipler, gerekce: '' });
    return (
        <Modal
            isOpen onClose={kapat} title="Karar Öner" altBaslik={`${v.no} ${v.konu}`} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Karara Sun" loading={bekliyor} disabled={eksikler(!o.oneri && 'Önerinizi seçin.', !o.supheTarihi && 'Şüphenin oluştuğu günü seçin.', yazin(o.gerekce, 'Gerekçeyi', 20))} onSubmit={() => calistir('ONER', () => vakaApi.oner(v.id, { ...o, oneri: o.oneri as VakaKarari, gerekce: o.gerekce.trim() }))} />}
        >
            <div className="space-y-4">
                <RadioGroup required name="oneri" label="Öneri" value={o.oneri} onChange={x => setO({ ...o, oneri: x as VakaKarari })} options={kararSecenekleri} />
                <div>
                    <DatePicker label="Şüphenin Oluştuğu Gün" required value={o.supheTarihi} onChange={supheTarihi => setO({ ...o, supheTarihi })} />
                    <p className="mt-1 text-xs text-slate-500">{v.bildirimSuresi} iş günlük bildirim süresi bu günden sayılır.</p>
                </div>
                <TipSecimi value={o.tipler} onChange={tipler => setO({ ...o, tipler })} />
                <FormTextarea label="Gerekçe" required rows={7} maxLength={10000} helperText="Neyi incelediniz, ne sonuca vardınız? En az 20 karakter" value={o.gerekce} onChange={e => setO({ ...o, gerekce: e.target.value })} />
            </div>
        </Modal>
    );
}

function KararPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const [k, setK] = useState({ karar: '' as VakaKarari | '', gerekce: '' });
    const oneri = v.notlar.find(n => n.islem === 'Karar önerildi');
    return (
        <Modal
            isOpen onClose={kapat} title="Karar Ver" altBaslik={`${v.no} ${v.konu}`} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Kararı Kaydet" loading={bekliyor} disabled={eksikler(!k.karar && 'Kararınızı seçin.', yazin(k.gerekce, 'Gerekçeyi', 20))} onSubmit={() => calistir('KARAR_VER', () => vakaApi.karar(v.id, { karar: k.karar as VakaKarari, gerekce: k.gerekce.trim() }))} />}
        >
            <div className="space-y-4">
                {oneri && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">{kimNeZaman(v.oneren?.displayName, v.oneriTarihi)} önerdi</p>
                        <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-line text-sm text-slate-700">{oneri.metin}</p>
                    </div>
                )}
                <RadioGroup required name="karar" label="Karar" value={k.karar} onChange={x => setK({ ...k, karar: x as VakaKarari })} options={kararSecenekleri} />
                <FormTextarea label="Gerekçe" required rows={6} maxLength={10000} helperText="En az 20 karakter" value={k.gerekce} onChange={e => setK({ ...k, gerekce: e.target.value })} />
            </div>
        </Modal>
    );
}

function BilgiPenceresi({ v, bekliyor, kapat, calistir }: Pencere) {
    const [b, setB] = useState({ konu: v.konu, sorumluId: v.sorumluId ?? '', supheTarihi: v.supheTarihi ? gunu(v.supheTarihi) : '', tipler: v.tipler });
    const incelemede = v.durum === 'INCELEMEDE';
    return (
        <Modal
            isOpen onClose={kapat} title="Bilgileri Düzenle" altBaslik={v.no} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={yazin(b.konu, 'Kişiyi ya da kuruluşu', 3)} onSubmit={() => calistir('BILGI_DUZENLE', () => vakaApi.bilgi(v.id, { konu: b.konu.trim(), sorumluId: b.sorumluId || null, supheTarihi: b.supheTarihi || null, tipler: b.tipler }))} />}
        >
            <div className="space-y-4">
                {incelemede && !v.musteriId && <FormInput label="Kişi ya da Kuruluş" required maxLength={200} value={b.konu} onChange={e => setB({ ...b, konu: e.target.value })} />}
                <CustomSelect label="Sorumlu" value={b.sorumluId} onChange={x => setB({ ...b, sorumluId: x as string })} options={[{ value: '', label: 'Atanmadı' }, ...v.sorumlular.map(k => ({ value: k.id, label: k.displayName, subtitle: k.title ?? undefined }))]} />
                {incelemede && <DatePicker label="Şüphenin Oluştuğu Gün" value={b.supheTarihi} onChange={supheTarihi => setB({ ...b, supheTarihi })} />}
                <TipSecimi value={b.tipler} onChange={tipler => setB({ ...b, tipler })} />
            </div>
        </Modal>
    );
}

function BildirimPenceresi({ v, duzeltme = false, bekliyor, kapat, calistir }: Pencere & { duzeltme?: boolean }) {
    const [b, setB] = useState({ tarih: v.bildirimTarihi ? gunu(v.bildirimTarihi) : gunu(new Date()), bildirimNo: v.bildirimNo ?? '', gerekce: '' });
    const [alindi, setAlindi] = useState<File | null>(null);
    const eksik = eksikler(!b.tarih && 'Bildirim tarihini seçin.', yazin(b.bildirimNo, 'MASAK kayıt numarasını'), duzeltme ? yazin(b.gerekce, 'Düzeltme gerekçesini', 10) : !alindi && 'Alındı belgesini yükleyin.');
    return (
        <Modal
            isOpen onClose={kapat} title={duzeltme ? 'Bildirim Bilgilerini Düzelt' : 'Bildirimi Kaydet'} altBaslik={`${v.no} ${v.konu}`} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={eksik} onSubmit={() => (duzeltme ? calistir('BILDIRIMI_DUZELT', () => vakaApi.bildirimDuzelt(v.id, b, alindi)) : calistir('BILDIRIMI_KAYDET', () => vakaApi.bildir(v.id, { tarih: b.tarih, bildirimNo: b.bildirimNo }, alindi!)))} />}
        >
            <div className="space-y-4">
                {!duzeltme && <Alert title="Önce bildirimi MASAK.Online’dan gönderin." description="Buraya gönderim tarihini, kayıt numarasını ve alındı belgesini girin. Kaydettikten sonra bildirim dosyası değişmez." />}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DatePicker label="Bildirim Tarihi" required value={b.tarih} onChange={tarih => setB({ ...b, tarih })} />
                    <FormInput label="MASAK Kayıt No" required maxLength={60} value={b.bildirimNo} onChange={e => setB({ ...b, bildirimNo: e.target.value })} />
                </div>
                <FileUpload label={duzeltme ? 'Yeni Alındı Belgesi' : 'Alındı Belgesi'} required={!duzeltme} description={duzeltme ? 'Değişmeyecekse boş bırakın. Yenisini yüklerseniz eskisi vakanın belgelerinde saklanır' : 'PDF ya da görsel, en fazla 25 MB'} accept=".pdf,.png,.jpg,.jpeg" maxSizeMB={25} multiple={false} onFileSelect={d => setAlindi(d?.[0] ?? null)} />
                {duzeltme && <FormTextarea label="Düzeltme Gerekçesi" required rows={3} maxLength={1000} helperText="En az 10 karakter" value={b.gerekce} onChange={e => setB({ ...b, gerekce: e.target.value })} />}
            </div>
        </Modal>
    );
}
