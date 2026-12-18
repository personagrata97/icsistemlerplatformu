import React, { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { clsx } from 'clsx';
import { AlertCircle } from 'lucide-react';
import { splitFormClasses } from '@/lib/form-class-utils';

export interface FormTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    label?: string;
    error?: string;
    helperText?: string;
    readOnlyView?: boolean;
    fullWidth?: boolean;
    textareaClassName?: string;
}

const FormTextarea = forwardRef<HTMLTextAreaElement, FormTextareaProps>(
    (
        {
            className,
            textareaClassName,
            label,
            error,
            fullWidth = true,
            helperText,
            id,
            required,
            rows = 3,
            readOnlyView,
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
                    <label
                        htmlFor={textareaId}
                        title={label}
                        className={clsx(
                            'block text-xs font-semibold leading-5 min-h-[20px] mb-1.5',
                            error ? 'text-rose-600' : 'text-slate-700'
                        )}
                    >
                        {label}
                        {required && !label.trim().endsWith('*') && (
                            <span className="text-rose-500 ml-0.5">*</span>
                        )}
                    </label>
                )}

                <div className="relative w-full">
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
                                'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-medium outline-none transition-all duration-200 resize-y',
                                'placeholder:text-slate-400 placeholder:font-normal text-slate-800',
                                forwardedInputClass,
                                textareaClassName,
                                error
                                    ? 'border-rose-300 text-rose-900 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
                                    : 'border-slate-200 text-slate-800 focus:border-primary focus:ring-4 focus:ring-primary/10 hover:border-slate-300 disabled:bg-slate-50 disabled:text-slate-500'
                            )}
                            {...props}
                        />
                    )}

                    {error && !readOnlyView && (
                        <div className="absolute right-3 top-3 flex items-start justify-center pointer-events-none text-rose-500">
                            <AlertCircle size={16} />
                        </div>
                    )}
                </div>

                {(error || helperText) && (
                    <div className="flex items-center gap-1.5 mt-1">
                        {error ? (
                            <span className="text-xs font-medium text-rose-500">{error}</span>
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
