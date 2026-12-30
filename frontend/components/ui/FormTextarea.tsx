import React, { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { clsx } from 'clsx';
import { AlertCircle } from 'lucide-react';
import { splitFormClasses } from '@/lib/form-class-utils';
import FieldLabel from './FieldLabel';
import { KapaliIpucu } from './Tooltip';
import type { KapaliNeden } from '@/lib/kapali';

export interface FormTextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'disabled'> {
    /** Alan kapalıysa nedeni, üzerine gelince görünür */
    disabled?: KapaliNeden;
    /** Başka bir işlem sürerken kapalı */
    bekle?: boolean;
    label?: string;
    error?: string;
    helperText?: string;
    readOnlyView?: boolean;
    fullWidth?: boolean;
    textareaClassName?: string;
    /** Etiketin sağında duran düğme */
    labelAction?: React.ReactNode;
}

const FormTextarea = forwardRef<HTMLTextAreaElement, FormTextareaProps>(
    (
        {
            className,
            textareaClassName,
            label,
            labelAction,
            error,
            fullWidth = true,
            helperText,
            id,
            required,
            rows = 3,
            readOnlyView,
            disabled,
            bekle,
            ...props
        },
        ref
    ) => {
        const generatedId = useId();
        const textareaId = id || `textarea-${generatedId}`;
        const { wrapperClass, forwardedInputClass } = splitFormClasses(className);

        return (
            <div className={clsx('flex flex-col', fullWidth ? 'w-full' : '', wrapperClass)}>
                {label && (
                    <div className="flex items-start justify-between gap-3">
                        <FieldLabel htmlFor={textareaId} label={label} required={required} error={!!error} />
                        {labelAction}
                    </div>
                )}

                <KapaliIpucu neden={disabled}><div className="relative w-full">
                    {readOnlyView ? (
                        <div className="block w-full min-h-[80px] rounded-xl border border-transparent bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 whitespace-pre-wrap">
                            {props.value || '-'}
                        </div>
                    ) : (
                        <textarea
                            id={textareaId}
                            ref={ref}
                            rows={rows}
                            required={required}
                            className={clsx(
                                'block w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium outline-none transition-all duration-200 resize-y',
                                'placeholder:text-slate-400 placeholder:font-normal text-slate-800',
                                forwardedInputClass,
                                textareaClassName,
                                !disabled && !bekle && 'bg-white',
                                error
                                    ? 'border-red-300 text-red-900 focus:border-red-500 focus:ring-4 focus:ring-red-500/10'
                                    : disabled || bekle ? 'cursor-not-allowed border-slate-200 bg-slate-50 !text-slate-500 focus-visible:ring-4 focus-visible:ring-primary/10' : 'border-slate-200 text-slate-800 focus:border-primary focus:ring-4 focus:ring-primary/10 hover:border-slate-300'
                            )}
                            {...props}
                            disabled={bekle}
                            readOnly={!!disabled || props.readOnly}
                            aria-disabled={!!disabled || undefined}
                        />
                    )}

                    {error && !readOnlyView && (
                        <div className="absolute right-3 top-3 flex items-start justify-center pointer-events-none text-red-500">
                            <AlertCircle size={16} />
                        </div>
                    )}
                </div></KapaliIpucu>

                {(error || helperText) && (
                    <div className="flex items-center gap-1.5 mt-1">
                        {error ? (
                            <span className="text-xs font-medium text-red-500">{error}</span>
                        ) : (
                            <span className="text-xs text-slate-500">{helperText}</span>
                        )}
                    </div>
                )}
            </div>
        );
    }
);

FormTextarea.displayName = 'FormTextarea';

export default FormTextarea;
