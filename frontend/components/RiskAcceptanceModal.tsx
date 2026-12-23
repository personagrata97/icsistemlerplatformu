import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormTextarea from '@/components/ui/FormTextarea';
import { FileUpload } from '@/components/ui/FileUpload';

interface RiskAcceptanceModalProps {
    onClose: () => void;
    onConfirm: (justification: string, file: File) => void | Promise<void>;
    findingTitle: string;
    bekliyor: boolean;
}

export default function RiskAcceptanceModal({ onClose, onConfirm, findingTitle, bekliyor }: RiskAcceptanceModalProps) {
    const [justification, setJustification] = useState('');
    const [file, setFile] = useState<File | null>(null);

    return (
        <Modal
            isOpen onClose={onClose} title="Risk Kabulü" size="md" isBusy={bekliyor}
            footer={
                <ModalFooter
                    onCancel={onClose} submitText="Riski Kabul Et" loading={bekliyor} disabled={!justification.trim() || !file}
                    onSubmit={() => file && onConfirm(justification.trim(), file)}
                />
            }
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">
                    <b>{findingTitle}</b> bulgusunda riskin üst yönetimce üstlenildiği kayda alınır ve bulgu "Risk Kabul Edildi" durumuyla sonuçlanır.
                </p>
                <FileUpload
                    label="Karar belgesi *"
                    description="Üst yönetim ya da yönetim kurulu kararını yükleyin"
                    accept=".pdf,.doc,.docx,.jpg,.png"
                    multiple={false}
                    onFileSelect={(files) => setFile(files?.[0] || null)}
                />
                <FormTextarea
                    label="Karar özeti" required rows={4} maxLength={2000} value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    placeholder="Kararın tarihi, sayısı ve gerekçesi"
                />
            </div>
        </Modal>
    );
}
