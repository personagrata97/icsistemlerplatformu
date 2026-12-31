'use client';

import React, { useState } from 'react';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { vakaApi } from '@/lib/vaka-api';
import { eksikler, yazin } from '@/lib/kapali';

/**
 * Şüpheli işlemin yazıldığı pencere. Ekip çalışanı Çalışma Alanım sayfasından ya da bulgudan, birim çalışanı kendi ekranından açar.
 * MASAK Uyum aynı pencereyle vaka açar. Çalışana sonuç ve vaka numarası söylenmez.
 */
export default function SuphePenceresi({ vaka = false, ilkAciklama = '', onClose, onAcildi }: { vaka?: boolean; ilkAciklama?: string; onClose: () => void; onAcildi?: (id: string) => void }) {
    const { showToast } = useToast();
    const [b, setB] = useState({ konu: '', musteriNo: '', islemTarihi: '', tutar: '', aciklama: ilkAciklama });
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async () => {
        setBekliyor(true);
        const bilgi = { konu: b.konu.trim(), musteriNo: b.musteriNo.trim() || undefined, islemTarihi: b.islemTarihi || undefined, tutar: b.tutar ? Number(b.tutar) : undefined, aciklama: b.aciklama.trim() };
        try {
            if (vaka) {
                const { id } = await vakaApi.ac(bilgi);
                showToast('Vaka açıldı.', 'success');
                onAcildi?.(id);
            } else {
                await vakaApi.icBildirim(bilgi);
                showToast('Bildiriminiz MASAK Uyum birimine iletildi.', 'success');
                onClose();
            }
        } catch (e) {
            showToast(getUserErrorMessage(e, vaka ? 'Vaka açılamadı.' : 'Bildirim gönderilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onClose} title={vaka ? 'Yeni Vaka' : "MASAK Uyum'a Bildir"} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={kaydet} submitText={vaka ? 'Vakayı Aç' : 'Gönder'} loading={bekliyor} disabled={eksikler(yazin(b.konu, 'Kişiyi ya da kuruluşu', 3), yazin(b.aciklama.replace(ilkAciklama.trim(), ''), 'Şüphenin nedenini', 20))} />}
        >
            <div className="space-y-4">
                {!vaka && <p className="text-sm text-slate-600">Şüpheli bulduğunuz işlemi yazın. İncelemeyi MASAK Uyum birimi yapar, MASAK&apos;a bildirimi gerekirse o birim gönderir. Yazdıklarınızı başka kimse görmez. Müşteriye ve çalışma arkadaşlarınıza bu bildirimden söz etmeyin.</p>}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput label="Kişi ya da Kuruluş" required maxLength={200} value={b.konu} onChange={e => setB({ ...b, konu: e.target.value })} />
                    <FormInput label="Müşteri No" maxLength={60} helperText="Müşteri değilse boş bırakın" value={b.musteriNo} onChange={e => setB({ ...b, musteriNo: e.target.value })} />
                    <DatePicker label="İşlem Tarihi" value={b.islemTarihi} onChange={islemTarihi => setB({ ...b, islemTarihi })} />
                    <MoneyInput label="Tutar" value={b.tutar} onChange={e => setB({ ...b, tutar: e.target.value })} />
                </div>
                <FormTextarea label="Şüphenin Nedeni" required rows={6} maxLength={4000} helperText="Ne oldu, ne söylendi, neyi olağan dışı buldunuz? En az 20 karakter" value={b.aciklama} onChange={e => setB({ ...b, aciklama: e.target.value })} />
            </div>
        </Modal>
    );
}
