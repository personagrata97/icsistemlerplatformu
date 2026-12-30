'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import PercentInput from '@/components/ui/PercentInput';
import { getUserErrorMessage } from '@/lib/error-utils';
import { riskApi } from '@/lib/risk-api';
import { hesapIletisi, LIMIT_ADI, type Gosterge } from '@/lib/risk-gosterge';
import { gostergeDegeri } from '@/lib/risk-uyari';
import { eksikler, yazin } from '@/lib/kapali';

/** Göstergenin erken uyarı eşiği ve kritik limiti */
export default function LimitPenceresi({ gosterge, onClose, onKaydedildi }: { gosterge: Gosterge; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [degerler, setDegerler] = useState<Record<string, string>>(() => Object.fromEntries(gosterge.limitler.map(l => [l.id, String(l.esik_deger)])));
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const degisen = gosterge.limitler.filter(l => Number(degerler[l.id]) !== l.esik_deger);
    const eksik = gosterge.limitler.some(l => degerler[l.id].trim() === '');
    const Alan = gosterge.birim === 'YUZDE' ? PercentInput : gosterge.birim === 'TUTAR' ? MoneyInput : FormInput;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            showToast(...hesapIletisi('Limitler kaydedildi.', await riskApi.updateLimits(gosterge.kod, degisen.map(l => ({ id: l.id, esik_deger: Number(degerler[l.id]) })), gerekce.trim())));
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Limitler kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Limitleri Düzenle" altBaslik={gosterge.ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki="RISK:LIMIT_EDIT" loading={bekliyor} disabled={eksikler(eksik ? 'Limitlerin hepsini yazın.' : !degisen.length && 'Limitlerde değişiklik yapmadınız.', yazin(gerekce, 'Değişikliğin gerekçesini', 10))} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">
                    {gosterge.deger === null ? 'Gösterge henüz hesaplanmadı.' : `Göstergenin son değeri ${gostergeDegeri(gosterge.deger, gosterge.birim)}.`} Kaydettiğinizde göstergeler yeni limitlere göre yeniden değerlendirilir.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {gosterge.limitler.map(l => (
                        <Alan
                            key={l.id} label={LIMIT_ADI[l.seviye]} required value={degerler[l.id]} helperText={l.karsilastirma === 'LT' ? 'Değer bunun altına inince' : 'Değer bunu aşınca'}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDegerler(d => ({ ...d, [l.id]: e.target.value }))}
                        />
                    ))}
                </div>
                <FormTextarea label="Değişikliğin gerekçesi" required rows={3} maxLength={500} helperText="En az 10 karakter. İşlem kaydına yazılır." value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}
