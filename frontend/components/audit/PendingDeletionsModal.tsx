import React from 'react';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import Button from '@/components/ui/Button';

interface PendingItem {
    id: string;
    code: string;
    title?: string;
    deletionReason: string;
    deletionComment?: string;
    type: 'Audit' | 'Finding';
}

interface PendingDeletionsModalProps {
    isOpen: boolean;
    onClose: () => void;
    items: PendingItem[];
    onApprove: (id: string, type: 'Audit' | 'Finding') => void;
    onReject: (id: string, type: 'Audit' | 'Finding') => void;
}

export default function PendingDeletionsModal({ isOpen, onClose, items, onApprove, onReject }: PendingDeletionsModalProps) {
    if (!items || items.length === 0) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Silinme Onayı Bekleyen Kayıtlar"
            size="lg"
            footer={<ModalFooter onCancel={onClose} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Silmeyi onayladığınız kayıt silinen kayıtlara taşınır. Reddettiğiniz kayıt önceki durumuna döner.</p>

                <div className="space-y-3 max-h-[60vh] overflow-y-auto px-1.5 py-1 -mx-1.5">
                    {items.map((item) => (
                        <div key={item.id} className="border border-slate-200 rounded-lg p-4 bg-white">
                            <div className="flex justify-between items-start gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <Badge variant={item.type === 'Audit' ? 'info' : 'warning'} size="sm">{item.type === 'Audit' ? 'Denetim' : 'Bulgu'}</Badge>
                                        <span className="tabular-nums text-xs text-slate-500">{item.code}</span>
                                    </div>
                                    <OverflowTooltip content={item.title || item.code}>
                                        <h4 className="font-medium text-slate-900 mb-2 truncate max-w-full">
                                            {item.title || item.code}
                                        </h4>
                                    </OverflowTooltip>

                                    <div className="text-sm text-slate-600 bg-slate-50 p-2 rounded border border-slate-100 mb-2">
                                        <p><span className="font-semibold">Gerekçe:</span> {item.deletionReason}</p>
                                        {item.deletionComment && (
                                            <p className="mt-1"><span className="font-semibold">Açıklama:</span> {item.deletionComment}</p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2 shrink-0 w-[130px]">
                                    <Button variant="danger" size="sm" onClick={() => onApprove(item.id, item.type)} className="w-full">Silmeyi Onayla</Button>
                                    <Button variant="secondary" size="sm" onClick={() => onReject(item.id, item.type)} className="w-full">Reddet</Button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </Modal>
    );
}
