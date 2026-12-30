import FormTextarea from '@/components/ui/FormTextarea';
import React from 'react';
import { Trash2, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { eksikler, yazin, type KapaliNeden } from '@/lib/kapali';

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Vazgeçme düğmesi pencereyi kapatmaktan farklı bir iş yapıyorsa verilir. */
    onCancel?: () => void;
    onConfirm: () => void;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    type?: 'danger' | 'warning' | 'info' | 'success' | 'primary';
    variant?: 'danger' | 'warning' | 'info' | 'success' | 'primary';
    isLoading?: boolean;
    requireReason?: boolean;
    reasonLabel?: string;
    /** Yazılan gerekçe; en az 10 karakter olmadan onaylanamaz */
    reason?: string;
    reasonPlaceholder?: string;
    onReasonChange?: (val: string) => void;
    /** Penceredeki ek alan eksikse nedeni */
    disabled?: KapaliNeden;
    children?: React.ReactNode;
}

export default function ConfirmModal({
    isOpen,
    onClose,
    onCancel = onClose,
    onConfirm,
    title = 'Onay Gerekli',
    message = 'Bu işlem yapılsın mı?',
    confirmText = 'Onayla',
    cancelText = 'Vazgeç',
    type,
    variant = 'danger',
    isLoading = false,
    requireReason = false,
    reasonLabel = 'Gerekçe',
    reason = '',
    reasonPlaceholder,
    onReasonChange,
    disabled,
    children
}: ConfirmModalProps) {
    const modalType = type || variant;
    const isDanger = modalType === 'danger';
    const isWarning = modalType === 'warning';
    const isSuccess = modalType === 'success';

    const getColors = () => {
        if (isDanger) return { icon: 'bg-red-50 text-red-600', btn: 'btn-danger' };
        if (isWarning) return { icon: 'bg-amber-50 text-amber-600', btn: 'btn-warning' };
        if (isSuccess) return { icon: 'bg-primary/10 text-primary', btn: 'btn-primary' };
        return { icon: 'bg-blue-50 text-blue-600', btn: 'btn-primary' };
    };

    const colors = getColors();

    const getIcon = () => {
        if (isDanger) return <Trash2 size={32} strokeWidth={1.5} />;
        if (isWarning) return <AlertCircle size={32} strokeWidth={1.5} />;
        if (isSuccess) return <CheckCircle2 size={32} strokeWidth={1.5} />;
        return <Info size={32} strokeWidth={1.5} />;
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            size={children ? 'md' : 'sm'}
            footer={
                <div className="flex gap-2 w-full">
                    <Button
                        variant="secondary"
                        type="button"
                        className="flex-1"
                        onClick={onCancel}
                        bekle={isLoading}
                    >
                        {cancelText}
                    </Button>
                    <Button
                        variant={isDanger ? 'danger' : 'primary'}
                        className="flex-1"
                        onClick={onConfirm}
                        isLoading={isLoading}
                        disabled={eksikler(requireReason && yazin(reason, 'Gerekçeyi', 10), disabled)}
                    >
                        {confirmText}
                    </Button>
                </div>
            }
        >
            <div className="text-center py-2">
                <div className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-3 ${colors.icon}`}>
                    {getIcon()}
                </div>
                {message && (
                    <p className="text-slate-600 text-sm leading-relaxed mb-4">
                        {message}
                    </p>
                )}
                {requireReason && (
                    <div className="text-left mb-4">
                        <FormTextarea
                            label={reasonLabel}
                            required rows={3} maxLength={1000} helperText="En az 10 karakter" value={reason}
                            placeholder={reasonPlaceholder}
                            onChange={(e) => onReasonChange && onReasonChange(e.target.value)}
                        />
                    </div>
                )}
                {children}
            </div>
        </Modal>
    );
}
