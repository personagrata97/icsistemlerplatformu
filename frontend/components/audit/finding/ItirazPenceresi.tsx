'use client';

import React, { useState } from 'react';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type Itiraz } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ITIRAZ_DURUMU, itirazBekliyor } from '@/lib/finding-status';
import { kimNeZaman } from '@/lib/format-utils';
import { eksikler, yazin } from '@/lib/kapali';

const EN_AZ = 10;

/** Birimin itirazı: müfettiş görüşünü yazar, müdür kararını verir. */
export default function ItirazPenceresi({ itiraz, bulgu, onClose, onKaydedildi }: { itiraz: Itiraz; bulgu: string; onClose: () => void; onKaydedildi: () => void }) {
    const { yetkili } = useAuth();
    const { showToast } = useToast();
    const bekliyor = itirazBekliyor(itiraz.durum);
    const kararVerir = bekliyor && yetkili('AUDIT:FINDING_APPROVE'), gorusYazar = bekliyor && !kararVerir && yetkili('AUDIT:EDIT');
    const [karar, setKarar] = useState<'KABUL_EDILDI' | 'REDDEDILDI' | ''>('');
    const [metin, setMetin] = useState(gorusYazar ? itiraz.mufettisGorusu ?? '' : '');
    const [kaydediliyor, setKaydediliyor] = useState(false);

    const kaydet = async () => {
        setKaydediliyor(true);
        try {
            if (kararVerir) await auditApi.decideConciliationObjection(itiraz.id, { durum: karar as 'KABUL_EDILDI', kararGerekce: metin.trim() });
            else await auditApi.addConciliationOpinion(itiraz.id, metin.trim());
            showToast(!kararVerir ? 'Görüşünüz kaydedildi.' : karar === 'KABUL_EDILDI' ? 'İtiraz kabul edildi, bulgu düzeltmeye açıldı.' : 'İtiraz reddedildi, birimden aksiyon planı bekleniyor.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kaydedilemedi.'), 'error');
            setKaydediliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Birimin İtirazı" altBaslik={bulgu} size="lg" isBusy={kaydediliyor}
            footer={kararVerir || gorusYazar ? (
                <ModalFooter
                    onCancel={onClose} onSubmit={kaydet} loading={kaydediliyor} submitText={kararVerir ? 'Kararı Kaydet' : 'Görüşü Kaydet'}
                    disabled={kararVerir ? eksikler(!karar && 'Kararınızı seçin.', yazin(metin, 'Karar gerekçesini', EN_AZ)) : yazin(metin, 'Görüşünüzü')}
                />
            ) : <ModalFooter onCancel={onClose} cancelText="Kapat" />}
        >
            <div className="space-y-5">
                <DetailMetaGrid items={[
                    { label: 'İtiraz Eden', value: kimNeZaman(itiraz.itirazEden?.displayName, itiraz.itirazTarihi) },
                    { label: 'Durum', value: <StatusBadge value={ITIRAZ_DURUMU[itiraz.durum] ?? itiraz.durum} /> },
                    ...(itiraz.kararVeren ? [{ label: 'Karar Veren', value: kimNeZaman(itiraz.kararVeren.displayName, itiraz.kararTarihi ?? undefined) }] : []),
                ]} />
                <MetinBolumu baslik="İtiraz Gerekçesi">{itiraz.itirazGerekce}</MetinBolumu>
                {!gorusYazar && <MetinBolumu baslik="Müfettişin Görüşü">{itiraz.mufettisGorusu}</MetinBolumu>}
                <MetinBolumu baslik="Karar Gerekçesi">{itiraz.kararGerekce}</MetinBolumu>
                {kararVerir && (
                    <RadioGroup
                        name="karar" label="Karar" kart value={karar} onChange={v => setKarar(v as 'KABUL_EDILDI')}
                        options={[
                            { value: 'KABUL_EDILDI', label: 'İtiraz haklı', description: 'Bulgu birimden geri alınır. Müfettiş bulguyu düzeltir ya da siler.' },
                            { value: 'REDDEDILDI', label: 'İtiraz haklı değil', description: 'Bulgu olduğu gibi kalır. Birim aksiyon planı girer, yeniden itiraz edemez.' },
                        ]}
                    />
                )}
                {(kararVerir || gorusYazar) && (
                    <FormTextarea
                        label={kararVerir ? 'Karar gerekçesi' : 'Görüşünüz'} required rows={4} maxLength={4000} value={metin} onChange={e => setMetin(e.target.value)}
                        helperText={kararVerir ? 'Birim bu gerekçeyi görür.' : 'Kararı verecek yetkili görür, birim görmez.'}
                    />
                )}
            </div>
        </Modal>
    );
}
