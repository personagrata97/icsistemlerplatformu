'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { YanitBirimi } from '@/lib/risk-uyari';
import { eksikler } from '@/lib/kapali';

/** Son tamamlanan ve içinde bulunulan yarıyıllar ile yıllar */
function donemler(): string[] {
    const yil = new Date().getFullYear();
    return [yil, yil - 1].flatMap(y => [`${y} Yılı`, `${y} İkinci Yarıyıl`, `${y} Birinci Yarıyıl`]);
}

/** Seçilen birimlerden kendi kontrollerini değerlendirmelerini ister */
export default function DegerlendirmeBaslatPenceresi({ onClose, onBaslatildi }: { onClose: () => void; onBaslatildi: () => void }) {
    const { showToast } = useToast();
    const [birimler, setBirimler] = useState<{ birim: string; kontrol: number }[] | null>(null);
    const [yanitVeren, setYanitVeren] = useState<YanitBirimi[]>([]);
    const [f, setF] = useState({ donem: '', birimler: [] as string[], sonTarih: '' });
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        Promise.all([kontrolApi.degerlendirilecekler(), kontrolApi.yanitBirimleri()]).then(([b, y]) => { setYanitVeren(y); setBirimler(b); }).catch(e => showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'));
    }, [showToast]);
    const kullanicisiVar = (birim: string) => yanitVeren.some(y => y.birim === birim && y.kisiler.length > 0);

    const baslat = async () => {
        setBekliyor(true);
        try {
            const { baslatilan } = await kontrolApi.degerlendirmeBaslat(f);
            showToast(`${baslatilan} birimden öz değerlendirme istendi.`, 'success');
            onBaslatildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Öz değerlendirme başlatılamadı.'), 'error');
            setBekliyor(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onClose} title="Öz Değerlendirme Başlat" size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Başlat" loading={bekliyor} disabled={eksikler(!f.donem && 'Dönem seçin.', !f.birimler.length && 'En az bir birim seçin.', !f.sonTarih && 'Son yanıt tarihini seçin.')} onSubmit={baslat} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Her birim, kendi kontrollerinin işleyip işlemediğini ve kalan riski Birim Portalı&apos;ndan değerlendirir.</p>
                <CustomSelect label="Dönem" required isCreatable placeholder="Dönem seçin ya da yazın" value={f.donem} onChange={v => setF({ ...f, donem: String(v) })} options={[...new Set([...donemler(), ...(f.donem ? [f.donem] : [])])].map(d => ({ value: d, label: d }))} />
                <CustomSelect
                    label="Birimler" required isMulti checkAllOption placeholder={birimler ? 'Birim seçin' : 'Birimler yükleniyor...'} bekle={!birimler} value={f.birimler} onChange={v => setF({ ...f, birimler: [v].flat() })}
                    options={(birimler ?? []).map(b => ({ value: b.birim, label: b.birim, disabled: !kullanicisiVar(b.birim) && 'Yanıt verecek kullanıcı tanımlı değil', subtitle: `${b.kontrol} kontrol` }))}
                />
                <DatePicker label="Son Yanıt Tarihi" required value={f.sonTarih} onChange={sonTarih => setF({ ...f, sonTarih })} />
            </div>
        </Modal>
    );
}
