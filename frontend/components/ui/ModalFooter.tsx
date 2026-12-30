'use client';

import React from 'react';
import Button from './Button';
import { clsx } from 'clsx';
import type { KapaliNeden } from '@/lib/kapali';

export interface ModalFooterProps {
    onCancel?: () => void;
    /** Verilmezse: bilgi girilen pencerede "Vazgeç", yalnızca okunan pencerede "Kapat". */
    cancelText?: string;
    hideCancel?: boolean;
    onSubmit?: () => void;
    submitText?: string;
    submitType?: 'button' | 'submit';
    submitForm?: string;
    submitYetki?: React.ComponentProps<typeof Button>['yetki'];
    submitVariant?: 'primary' | 'danger' | 'success' | 'warning' | 'secondary';
    loading?: boolean;
    /** Kaydetme düğmesi kapalıysa nedeni */
    disabled?: KapaliNeden;
    /** Başka bir işlem sürerken ya da veri okunurken kaydetme kapalı */
    bekle?: boolean;
    extraLeft?: React.ReactNode;
    extraRight?: React.ReactNode;
    children?: React.ReactNode;
    className?: string;
}

export default function ModalFooter({
    onCancel,
    cancelText,
    hideCancel = false,
    onSubmit,
    submitText = onSubmit && 'Kaydet',
    submitType = 'button',
    submitForm,
    submitYetki,
    submitVariant = 'primary',
    loading = false,
    disabled,
    bekle = false,
    extraLeft,
    extraRight,
    children,
    className = '',
}: ModalFooterProps) {
    return (
        <div className={clsx('w-full flex flex-wrap items-center justify-between gap-3', className)}>
            <div className="flex items-center gap-2 empty:hidden">{extraLeft}</div>
            <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto max-sm:w-full max-sm:[&>button]:flex-1">
                {!hideCancel && onCancel && (
                    <Button type="button" variant="secondary" onClick={onCancel} bekle={loading}>
                        {cancelText ?? (submitText || React.Children.toArray(children).length > 0 ? 'Vazgeç' : 'Kapat')}
                    </Button>
                )}
                {children}
                {submitText && (
                    <Button
                        type={submitType}
                        form={submitForm}
                        yetki={submitYetki}
                        variant={submitVariant}
                        onClick={submitType === 'submit' && !onSubmit ? undefined : onSubmit}
                        isLoading={loading}
                        disabled={disabled}
                        bekle={bekle}
                    >
                        {submitText}
                    </Button>
                )}
                {extraRight}
            </div>
        </div>
    );
}
