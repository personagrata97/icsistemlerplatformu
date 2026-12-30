import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { rolApi, type RolSatiri } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { yazin } from '@/lib/kapali';

/** Yeni rol, istenirse var olan bir rolün yetkileriyle başlar; ya da kuruma özel rolün adı ve açıklaması düzenlenir. */
export default function RolPenceresi({ rol, roller = [], kaynakId = '', onClose, onKaydedildi }: { rol?: { id: string; name: string; description: string | null }; roller?: RolSatiri[]; kaynakId?: string; onClose: () => void; onKaydedildi: (id: string) => void }) {
    const { showToast } = useToast();
    const [form, setForm] = useState({ name: rol?.name ?? '', description: rol?.description ?? '', kaynakId });
    const [bekliyor, setBekliyor] = useState(false);
    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { id } = await rolApi.kaydet(rol?.id ?? null, { name: form.name.trim(), description: form.description.trim(), ...(!rol && { kaynakId: form.kaynakId || undefined }) });
            showToast(rol ? 'Rol kaydedildi.' : 'Rol eklendi.', 'success');
            onKaydedildi(id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Rol kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} size="md" title={rol ? 'Rolü Düzenle' : 'Yeni Rol'} altBaslik={rol?.name} isBusy={bekliyor} footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={yazin(form.name, 'Rol adını', 3)} onSubmit={kaydet} />}>
            <div className="space-y-4">
                <FormInput label="Rol Adı" required maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                <FormTextarea label="Açıklama" rows={2} maxLength={500} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                {!rol && <CustomSelect label="Örnek Alınacak Rol" showSearch value={form.kaynakId} onChange={v => setForm({ ...form, kaynakId: String(v) })} options={[{ value: '', label: 'Yetkisiz başla' }, ...roller.map(r => ({ value: r.id, label: r.name, subtitle: `${r.yetkiSayisi} yetki` }))]} />}
            </div>
        </Modal>
    );
}
