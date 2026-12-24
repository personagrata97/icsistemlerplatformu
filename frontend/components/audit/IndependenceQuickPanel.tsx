'use client';

import React, { useState } from 'react';
import { Scale } from 'lucide-react';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import SectionCard from '@/components/ui/SectionCard';
import IndependenceExceptionModal, { type CatismaBildirimi } from './modals/IndependenceExceptionModal';
import { auditApi, type DenetimAkisi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

interface IndependenceQuickPanelProps {
    auditId: string;
    beyan: NonNullable<DenetimAkisi['beyan']>;
    onDeclared: () => void;
}

/** Ekip üyesinin bu denetim için verdiği bağımsızlık beyanı */
export default function IndependenceQuickPanel({ auditId, beyan, onDeclared }: IndependenceQuickPanelProps) {
    const { showToast } = useToast();
    const [kabul, setKabul] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);
    const [catismaAcik, setCatismaAcik] = useState(false);

    const gonder = async (catisma?: CatismaBildirimi) => {
        setBekliyor(true);
        try {
            await auditApi.createIndependenceDeclaration({ auditId, hasConflict: !!catisma, ...catisma });
            showToast(catisma ? 'Çıkar çatışması bildiriminiz incelemeye gönderildi.' : 'Bağımsızlık beyanınız kaydedildi.', 'success');
            setCatismaAcik(false);
            onDeclared();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Beyan kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (beyan.durum === 'Onaylandı') return null;
    if (beyan.durum) {
        return <Alert variant="warning" size="sm" title="Bağımsızlık beyanınız onay bekliyor" description="Müdür onaylayınca denetimin çalışma sekmeleri açılır." />;
    }

    return (
        <SectionCard title="Bağımsızlık Beyanı" subtitle="Bu denetimde çalışmaya başlamadan önce beyan vermeniz gerekir." icon={<Scale />}>
            <div className="space-y-4">
                <Checkbox
                    id="bagimsizlik-beyani" checked={kabul} onChange={setKabul} className="w-full items-start"
                    label={(
                        <span className="text-sm text-slate-700 block">
                            Denetlenen birimle ya da çalışanlarıyla mali ilişkim, akrabalığım veya tarafsızlığımı etkileyecek bir geçmiş görevim olmadığını;
                            denetim süresince tarafsız davranacağımı beyan ederim.
                        </span>
                    )}
                />
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" size="sm" disabled={bekliyor} onClick={() => setCatismaAcik(true)}>Çıkar Çatışması Bildir</Button>
                    <Button size="sm" disabled={!kabul} isLoading={bekliyor && !catismaAcik} onClick={() => gonder()}>Beyan Ver</Button>
                </div>
            </div>
            {catismaAcik && <IndependenceExceptionModal bekliyor={bekliyor} onClose={() => setCatismaAcik(false)} onSubmit={gonder} />}
        </SectionCard>
    );
}
