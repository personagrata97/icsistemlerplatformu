'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { modulAdi, organizationApi, type YonetilenBirim } from '@/lib/organization-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Birimin pasife alınması; personeli, süren işleri ve modülleri seçilen birime geçer. */
export default function BirimPasifPenceresi({ birim: b, birimler, onClose, onBitti }: { birim: YonetilenBirim; birimler: YonetilenBirim[]; onClose: () => void; onBitti: () => void }) {
    const { showToast } = useToast();
    const [devirId, setDevirId] = useState('');
    const [gerekce, setGerekce] = useState('');
    const [suruyor, setSuruyor] = useState(false);
    const { personel, surenIs } = b.kayit;
    const devirGerekir = !!(personel || surenIs || b.moduller.length);
    const gecenler = [personel && `${personel.toLocaleString('tr-TR')} kişi`, surenIs && `${surenIs.toLocaleString('tr-TR')} süren iş`, b.moduller.length && `${b.moduller.map(modulAdi).join(', ')} modülü`].filter(Boolean).join(', ');

    const uygula = async () => {
        setSuruyor(true);
        try {
            await organizationApi.pasifeAl(b.id, { gerekce: gerekce.trim(), devirId: devirId || null });
            showToast('Birim pasife alındı.', 'success');
            onBitti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Birim pasife alınamadı.'), 'error');
            setSuruyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onClose} size="md" title="Birimi Pasife Al" altBaslik={b.name} isBusy={suruyor}
            footer={<ModalFooter onCancel={onClose} submitText="Pasife Al" submitVariant="danger" loading={suruyor} disabled={eksikler(devirGerekir && !devirId && 'Devralacak birimi seçin.', yazin(gerekce, 'Gerekçeyi', 10))} onSubmit={uygula} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">{devirGerekir ? `Seçeceğiniz birime geçecekler: ${gecenler}. Tamamlanmış kayıtlar ${b.name} adıyla kalır.` : 'Birim yeni kayıtlarda seçilemez, eski kayıtlarda adıyla kalır. İstenirse yeniden etkinleştirilir.'}</p>
                {devirGerekir && <CustomSelect label="Devralacak birim" required showSearch value={devirId} onChange={v => setDevirId(String(v))} placeholder="Birim seçin" options={birimler.filter(x => x.isActive && x.id !== b.id).map(x => ({ value: x.id, label: x.name, subtitle: x.type }))} />}
                <FormTextarea label="Gerekçe" required rows={3} maxLength={1000} value={gerekce} onChange={e => setGerekce(e.target.value)} placeholder="Örnek: Yönetim Kurulu kararıyla iki birim birleştirildi." helperText="En az 10 karakter" />
            </div>
        </Modal>
    );
}
