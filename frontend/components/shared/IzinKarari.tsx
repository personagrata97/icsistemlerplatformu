'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { IZIN, izinApi, izinBekliyor, type Izin } from '@/lib/izin-api';

/** Yöneticinin izin talebini onayladığı ya da reddettiği, onaylı izni iptal ettiği pencere */
export default function IzinKarari({ izin, kisi, onKapat, onDegisti }: { izin: Izin; kisi: string; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const bekliyor = izinBekliyor(izin.status);

    const kararVer = async (karar: string, ileti: string) => {
        setMesgul(true);
        try {
            await izinApi.karar(izin.id, karar, gerekce);
            showToast(ileti, 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title={bekliyor ? 'İzin Talebi' : 'İzin'} altBaslik={kisi}
            footer={bekliyor ? (
                <ModalFooter onCancel={onKapat} submitText="Onayla" onSubmit={() => kararVer(IZIN.ONAYLI, 'İzin onaylandı.')} loading={mesgul}>
                    <Button variant="danger" disabled={mesgul || !gerekce.trim()} onClick={() => kararVer(IZIN.RET, 'İzin talebi reddedildi.')}>Reddet</Button>
                </ModalFooter>
            ) : <ModalFooter onCancel={onKapat} submitText="İzni İptal Et" submitVariant="danger" onSubmit={() => kararVer(IZIN.IPTAL, 'İzin iptal edildi.')} loading={mesgul} disabled={!gerekce.trim()} />}
        >
            <div className="space-y-4">
                <DetailMetaGrid items={[
                    { label: 'İzin Türü', value: izin.type },
                    { label: 'Durum', value: <StatusBadge value={izin.status} size="sm" /> },
                    { label: 'Tarih', value: <DateDisplay value={izin.startDate} endDate={izin.endDate} /> },
                    ...(izin.workdays !== undefined ? [{ label: 'Süre', value: `${izin.workdays} iş günü` }] : []),
                    { label: 'Vekil', value: izin.proxyUser?.displayName ?? '-' },
                    ...(izin.description ? [{ label: 'Açıklama', value: <span className="whitespace-pre-wrap">{izin.description}</span>, colSpan: 2 as const }] : []),
                ]} />
                <FormTextarea label={bekliyor ? 'Not (ret için zorunlu)' : 'İptal Gerekçesi'} required={!bekliyor} rows={3} value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}
