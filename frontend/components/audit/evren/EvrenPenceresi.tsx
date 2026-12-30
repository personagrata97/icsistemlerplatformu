'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, type EvrenBilgisi } from '@/lib/evren';
import { eksikler, yazin } from '@/lib/kapali';

interface Props { birim: EvrenBilgisi; bekliyor: boolean; onClose: () => void; onKaydet: (b: EvrenBilgisi) => void }

/** Birimin denetim bilgileri. Birime bağlı kaydın adı ve türü organizasyondan gelir, burada değişmez. */
export default function EvrenPenceresi({ birim, bekliyor, onClose, onKaydet }: Props) {
    const { showToast } = useToast();
    const [b, setB] = useState<EvrenBilgisi>({
        name: birim.name, orgUnitId: birim.orgUnitId, code: birim.code, description: birim.description, denetimAraligi: birim.denetimAraligi, tahminiGun: birim.tahminiGun,
        oncekiDenetim: birim.oncekiDenetim?.slice(0, 10) ?? null, zorunluDenetim: birim.zorunluDenetim, zorunluDayanak: birim.zorunluDayanak,
    });
    const [baglanabilir, setBaglanabilir] = useState<{ value: string; label: string; subtitle: string }[]>([]);
    const konu = !birim.orgUnitId;
    useEffect(() => {
        if (konu) evrenApi.eklenebilir().then(l => setBaglanabilir(l.map(x => ({ value: x.id, label: x.name, subtitle: x.type })))).catch(e => showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'));
    }, [konu, showToast]);
    const yaz = (degisen: Partial<EvrenBilgisi>) => setB(x => ({ ...x, ...degisen }));
    const sayi = (alan: 'denetimAraligi' | 'tahminiGun') => ({ type: 'number', min: 1, value: b[alan] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => yaz({ [alan]: e.target.value ? Math.trunc(Number(e.target.value)) : null }) });

    return (
        <Modal
            isOpen onClose={onClose} title="Birimi Düzenle" altBaslik={birim.name} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} loading={bekliyor} disabled={eksikler(yazin(b.name, 'Adını'), yazin(b.code, 'Bulgu kısaltmasını'))} onSubmit={() => onKaydet(b)} />}
        >
            <div className="space-y-4">
                {konu && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FormInput label="Ad" required maxLength={200} value={b.name} disabled={!!b.orgUnitId && 'Ad, organizasyondaki birimden gelir.'} onChange={e => yaz({ name: e.target.value })} />
                        <CustomSelect
                            label="Organizasyondaki Birim" isSearchable value={b.orgUnitId ?? ''} options={[{ value: '', label: 'Birime bağlı değil' }, ...baglanabilir]}
                            onChange={v => yaz({ orgUnitId: v ? String(v) : null, name: v ? baglanabilir.find(x => x.value === v)!.label : birim.name })}
                        />
                    </div>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput label="Bulgu Kısaltması" required maxLength={5} helperText={`Bulgu numarasının başına gelir: ${b.code || 'KAD'}-${new Date().getFullYear()}-001`} value={b.code} onChange={e => yaz({ code: e.target.value.toLocaleUpperCase('tr-TR') })} />
                    <FormInput label="Denetim Aralığı (yıl)" max={20} helperText="Boşsa risk seviyesine göre belirlenir" {...sayi('denetimAraligi')} />
                    <FormInput label="Denetim Süresi (iş günü)" max={365} helperText="Denetim planına bu süreyle eklenir" {...sayi('tahminiGun')} />
                    <DatePicker label="Pharos'tan Önceki Son Denetim" value={b.oncekiDenetim ?? ''} onChange={v => yaz({ oncekiDenetim: v || null })} />
                </div>
                <FormTextarea label="Açıklama" rows={2} maxLength={2000} value={b.description ?? ''} onChange={e => yaz({ description: e.target.value })} />
                <div className="space-y-3">
                    <Checkbox checked={b.zorunluDenetim} onChange={zorunluDenetim => yaz({ zorunluDenetim })} label="Denetlenmesi mevzuat ya da yönetim kurulu kararı gereği zorunlu" />
                    {b.zorunluDenetim && <FormInput label="Dayanak" maxLength={300} placeholder="Mevzuat maddesi ya da karar numarası" value={b.zorunluDayanak ?? ''} onChange={e => yaz({ zorunluDayanak: e.target.value })} />}
                </div>
            </div>
        </Modal>
    );
}
