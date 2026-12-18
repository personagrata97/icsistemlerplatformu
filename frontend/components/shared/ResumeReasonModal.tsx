'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import { useToast } from '@/components/Toast';

export type ResumeModuleKey = 'audit' | 'control' | 'risk' | 'sanction' | 'portal';

interface ResumeReasonModalProps {
    isOpen: boolean;
    onClose: () => void;
    staffId?: string | null;
    module?: ResumeModuleKey;
    returnTo?: string;
    onConfirm?: (reason: string) => void;
}

export default function ResumeReasonModal({
    isOpen,
    onClose,
    staffId,
    module = 'audit',
    returnTo,
    onConfirm,
}: ResumeReasonModalProps) {
    const router = useRouter();
    const { showToast } = useToast();
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (isOpen) {
            setReason('');
        }
    }, [isOpen]);

    const handleSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmed = reason.trim();
        if (!trimmed) {
            showToast('Lütfen oluşturma nedenini belirtin', 'error');
            return;
        }
        if (onConfirm) {
            onConfirm(trimmed);
            onClose();
            return;
        }
        if (!staffId) {
            showToast('Personel bilgisi bulunamadı.', 'error');
            return;
        }
        onClose();
        const params = new URLSearchParams({
            reason: trimmed,
            module,
        });
        if (returnTo && returnTo.startsWith('/')) {
            params.set('returnTo', returnTo);
        }
        router.push(`/audit/staff/${staffId}/ozgecmis?${params.toString()}`);
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Özgeçmiş Oluşturma Nedeni"
            size="md"
            footer={
                <div className="flex gap-3 w-full justify-end">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        İptal
                    </Button>
                    <Button type="button" variant="primary" onClick={() => handleSubmit()}>
                        Özgeçmişi Hazırla
                    </Button>
                </div>
            }
        >
            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                        <Shield size={24} />
                    </div>
                    <div>
                        <p className="text-gray-500 text-sm">
                            Özgeçmiş raporu oluşturulmadan önce, kurumsal politika veya yasal mevzuat gereği talep nedenini belirtmeniz gerekmektedir.
                        </p>
                    </div>
                </div>

                <FormInput
                    label="Talep/Oluşturma Nedeni"
                    type="text"
                    placeholder="Örn: Denetim Talebi, Atama Süreci vb."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    autoFocus
                />
            </form>
        </Modal>
    );
}
