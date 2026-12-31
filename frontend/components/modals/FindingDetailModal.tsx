'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, History, Maximize2 } from 'lucide-react';
import BulguIcerigi, { BulguKunyesi, BulguOnayNotlari } from '@/components/audit/finding/BulguIcerigi';
import BulguIslemleri from '@/components/audit/finding/BulguIslemleri';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import type { Finding } from '@/lib/audit-api';

interface FindingDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    finding: Finding | null;
    /** İşlem yapıldıktan sonra çağrılır, listeyi tazeler */
    onDegisti: () => void;
    onEdit?: (finding: Finding) => void;
}

/** Listeden açılan bulgu. Bulgunun sayfasıyla aynı künyeyi, metinleri ve işlemleri gösterir. */
export default function FindingDetailModal({ isOpen, onClose, finding, onDegisti, onEdit }: FindingDetailModalProps) {
    const router = useRouter();
    const [sekme, setSekme] = useState('details');
    useEffect(() => { setSekme('details'); }, [finding?.id, isOpen]);

    if (!isOpen || !finding) return null;

    return (
        <Modal
            isOpen sabitYukseklik size="2xl" onClose={onClose} title="Bulgu" altBaslik={finding.code}
            footer={
                <ModalFooter
                    extraLeft={
                        <>
                            <Button variant="secondary" onClick={onClose}>Kapat</Button>
                            <Button variant="secondary" leftIcon={<Maximize2 size={16} />} onClick={() => router.push(`/audit/findings/${finding.id}`)}>Tam Sayfada Aç</Button>
                        </>
                    }
                >
                    <BulguIslemleri bulgu={finding} onDegisti={() => { onDegisti(); onClose(); }} onDuzenle={onEdit && (() => onEdit(finding))} />
                </ModalFooter>
            }
        >
            <div className="space-y-5">
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge value={finding.riskLevel} type="risk" />
                        <StatusBadge value={finding.status} />
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{finding.title}</h2>
                </div>
                <SegmentedTabs
                    tabs={[{ id: 'details', label: 'Detaylar', icon: FileText }, { id: 'history', label: 'Geçmiş', icon: History }]}
                    activeTab={sekme} onChange={setSekme}
                />
                {sekme === 'details' ? (
                    <>
                        <BulguOnayNotlari bulgu={finding} />
                        <BulguKunyesi bulgu={finding} />
                        <BulguIcerigi bulgu={finding} />
                    </>
                ) : <HistoryTimeline logs={finding.history ?? []} emptyMessage="Bu bulguda henüz bir işlem yapılmamış." />}
            </div>
        </Modal>
    );
}
