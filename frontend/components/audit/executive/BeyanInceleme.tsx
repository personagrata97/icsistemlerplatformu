'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { BekleyenBeyan } from '@/lib/panel';

/** Yöneticinin bağımsızlık beyanını onayladığı ya da kişinin görevlendirilmesini engellediği pencere */
export default function BeyanInceleme({ beyan, kisi, onKapat, onDegisti }: { beyan: BekleyenBeyan; kisi: string; onKapat: () => void; onDegisti: () => void }) {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [not, setNot] = useState(beyan.reviewNotes ?? '');
    const [mesgul, setMesgul] = useState(false);
    const kendisi = beyan.userId === user?.id;
    const cevap = (var_: boolean) => <Badge variant={var_ ? 'danger' : 'success'} size="sm">{var_ ? 'Var' : 'Yok'}</Badge>;

    const sonuclandir = async (status: 'Onaylandı' | 'Sorun Var') => {
        setMesgul(true);
        try {
            await auditApi.reviewIndependenceDeclaration(beyan.id, { status, reviewNotes: not.trim() || undefined });
            showToast(status === 'Onaylandı' ? 'Beyan onaylandı.' : 'Görevlendirme engeli kaydedildi.', 'success');
            onDegisti();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="md" title="Bağımsızlık Beyanı" altBaslik={kisi}
            footer={
                <ModalFooter onCancel={onKapat} submitText="Onayla" onSubmit={() => sonuclandir('Onaylandı')} loading={mesgul} disabled={kendisi}>
                    <Button variant="danger" onClick={() => sonuclandir('Sorun Var')} disabled={mesgul || kendisi || !not.trim()}>Görevlendirmeyi Engelle</Button>
                </ModalFooter>
            }
        >
            <div className="space-y-4">
                {kendisi && <Alert variant="warning" title="Kendi beyanınızı onaylayamazsınız." />}
                <DetailMetaGrid items={[
                    { label: 'Kapsam', value: beyan.audit ? [beyan.audit.auditCode, beyan.audit.title].filter(Boolean).join(' - ') : `${beyan.year} yılı`, colSpan: 2 },
                    { label: 'Beyan Türü', value: beyan.declarationType },
                    { label: 'Beyan Tarihi', value: <DateDisplay value={beyan.createdAt} format="datetime" /> },
                    { label: 'Mali çıkar ilişkisi', value: cevap(beyan.hasFinancialLink) },
                    { label: 'Birimde yakını', value: cevap(beyan.hasFamilyLink) },
                    { label: 'Birimde son iki yılda görevi', value: cevap(beyan.hasPreviousRole) },
                    { label: 'Diğer çıkar çatışması', value: cevap(beyan.hasOtherIssue) },
                    ...(beyan.conflictDetails ? [{ label: 'Açıklama', value: <span className="whitespace-pre-wrap">{beyan.conflictDetails}</span>, colSpan: 2 as const }] : []),
                ]} />
                <FormTextarea label="Not (engel için zorunlu)" rows={3} value={not} onChange={e => setNot(e.target.value)} />
            </div>
        </Modal>
    );
}
