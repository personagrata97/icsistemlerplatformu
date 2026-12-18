import React, { InputHTMLAttributes, forwardRef, useId } from 'react';
import { clsx } from 'clsx';
import { AlertCircle } from 'lucide-react';
import DatePicker from './DatePicker';
import { splitFormClasses } from '@/lib/form-class-utils';

export interface FormInputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
    fullWidth?: boolean;
    helperText?: string;
    inputClassName?: string;
    readOnlyView?: boolean;
}

const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
    (
        {
            className,
            label,
            error,
            leftIcon,
            rightIcon,
            fullWidth = true,
            helperText,
            inputClassName,
            id,
            required,
            readOnlyView,
            ...props
        },
        ref
    ) => {
        const generatedId = useId();
        const inputId = id || `input-${generatedId}`;
        const { wrapperClass, forwardedInputClass } = splitFormClasses(className);

        return (
            <div className={clsx('flex flex-col', fullWidth ? 'w-full' : '', wrapperClass)}>
                {label && (
                    <label
                        htmlFor={inputId}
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

                <div className="relative flex items-center w-full">
                    {leftIcon && (
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none text-slate-400 z-10">
                            {leftIcon}
                        </div>
                    )}

                    {readOnlyView ? (
                        <div
                            className={clsx(
                                'flex-1 w-full h-[42px] flex items-center rounded-xl border border-transparent bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900',
                                leftIcon && 'pl-9',
                                rightIcon && 'pr-9',
                                forwardedInputClass,
                                inputClassName
                            )}
                        >
                            {props.value || '-'}
                        </div>
                    ) : props.type === 'date' ? (
                        <DatePicker
                            id={inputId}
                            value={props.value !== undefined && props.value !== null ? String(props.value) : ''}
                            onChange={(dateStr) => {
                                if (props.onChange) {
                                    props.onChange({ target: { value: dateStr, name: props.name || '' } } as any);
                                }
                            }}
                            disabled={props.disabled || props.readOnly}
                            error={Boolean(error)}
                            required={required}
                            className="w-full"
                        />
                    ) : (
                        <input
                            id={inputId}
                            ref={ref}
                            required={required}
                            className={clsx(
                                'flex-1 w-full h-[42px] rounded-xl border bg-white px-3.5 text-sm font-medium outline-none transition-all duration-200',
                                'placeholder:text-slate-400 placeholder:font-normal text-slate-800',
                                leftIcon && 'pl-9',
                                rightIcon && 'pr-9',
                                forwardedInputClass,
                                inputClassName,
                                error
                                    ? 'border-rose-300 text-rose-900 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
                                    : 'border-slate-200 text-slate-800 focus:border-primary focus:ring-4 focus:ring-primary/10 hover:border-slate-300 disabled:bg-slate-50 disabled:text-slate-500'
                            )}
                            {...props}
                        />
                    )}

                    {rightIcon && (
                        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 z-10">
                            {rightIcon}
                        </div>
                    )}

                    {error && !rightIcon && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none text-rose-500 z-10">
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

FormInput.displayName = 'FormInput';

export default FormInput;
