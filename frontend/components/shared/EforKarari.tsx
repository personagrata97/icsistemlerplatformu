'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { EFOR, eforApi, saatYaz, type EforlaPersonel, type EforModulu } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler, yazin } from '@/lib/kapali';

/** Personelin seçilen aydaki eforu. Yönetici bekleyen kayıtları onaylar ya da düzeltilmesi için geri gönderir. */
export default function EforKarari({ modul, kisi, donem, onKapat, onDegisti }: { modul: EforModulu; kisi: EforlaPersonel; donem: string; onKapat: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const bekleyenler = kisi.kayitlar.filter(e => e.status === EFOR.ONAYDA).map(e => e.id);
    const kararli = bekleyenler.length > 0 && !kisi.kendisi;
    const [secilen, setSecilen] = useState(() => new Set(bekleyenler));
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);

    const kararVer = async (karar: string) => {
        setMesgul(true);
        try {
            await eforApi.karar(modul, [...secilen], karar, gerekce);
            showToast(karar === EFOR.ONAYLI ? 'Efor onaylandı.' : 'Efor düzeltilmesi için geri gönderildi.', 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="2xl" title={`${donem} Eforu`} altBaslik={kisi.displayName}
            footer={kararli ? (
                <ModalFooter onCancel={onKapat} submitText={`Onayla (${secilen.size})`} onSubmit={() => kararVer(EFOR.ONAYLI)} loading={mesgul} disabled={!secilen.size && 'En az bir kayıt seçin.'}>
                    <Button variant="secondary" bekle={mesgul} disabled={eksikler(!secilen.size && 'En az bir kayıt seçin.', yazin(gerekce, 'Neyin düzeltileceğini nota'))} onClick={() => kararVer(EFOR.REVIZYON)}>Revizyon İste</Button>
                </ModalFooter>
            ) : <ModalFooter onCancel={onKapat} />}
        >
            <div className="space-y-4">
                <DataTable
                    data={kisi.kayitlar} rowKey="id" emptyTitle="Efor kaydı yok" emptyDescription="" selectable={kararli} selectedKeys={secilen}
                    onSelectionChange={k => setSecilen(new Set([...k].filter(id => bekleyenler.includes(id))))}
                    columns={[
                        { key: 'date', header: 'Tarih', render: e => <DateDisplay value={e.date} /> },
                        { key: 'activityType', header: 'Çalışma Türü' },
                        ...(modul === 'audit' ? [{ key: 'audit', header: 'Denetim', align: 'left' as const, render: (e: EforlaPersonel['kayitlar'][number]) => e.audit?.title ?? '-' }] : []),
                        { key: 'description', header: 'Yapılan İş', align: 'left', grow: true, render: e => e.description || '-' },
                        { key: 'hours', header: 'Süre', render: e => <span className="whitespace-nowrap">{saatYaz(e.hours)}</span> },
                        { key: 'status', header: 'Durum', render: e => <StatusBadge value={e.status} size="sm" /> },
                    ]}
                />
                {kararli && <FormTextarea label="Not (revizyon için zorunlu)" rows={2} value={gerekce} onChange={e => setGerekce(e.target.value)} />}
            </div>
        </Modal>
    );
}
