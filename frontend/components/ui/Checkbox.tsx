import React, { useEffect, useRef } from 'react';
import { Check, Minus } from 'lucide-react';

interface CheckboxProps {
    id?: string;
    checked: boolean;
    indeterminate?: boolean;
    onChange: (checked: boolean) => void;
    label?: React.ReactNode;
    disabled?: boolean;
    className?: string;
    required?: boolean;
    onClick?: (e: React.MouseEvent) => void;
}

export default function Checkbox({
    id,
    checked,
    indeterminate = false,
    onChange,
    label,
    disabled = false,
    className = '',
    required = false,
    onClick
}: CheckboxProps) {
    const inputId = id || `checkbox-${Math.random().toString(36).substring(2, 9)}`;
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.indeterminate = indeterminate;
        }
    }, [indeterminate]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (disabled) return;
        onChange(e.target.checked);
    };

    return (
        <label
            htmlFor={inputId}
            onClick={onClick}
            className={`inline-flex items-center gap-2.5 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
        >
            <div className="relative flex items-center shrink-0">
                <input
                    ref={inputRef}
                    type="checkbox"
                    id={inputId}
                    className="sr-only"
                    checked={checked}
                    onChange={handleChange}
                    disabled={disabled}
                    required={required}
                />
                <div
                    className={`
                        w-5 h-5 rounded-md border-2 transition-all duration-200 flex items-center justify-center
                        ${checked || indeterminate
                            ? 'bg-primary border-primary shadow-sm shadow-primary/20'
                            : 'bg-white border-slate-300 hover:border-primary'}
                    `}
                >
                    {checked && !indeterminate && (
                        <Check size={14} className="text-white stroke-[3px] animate-in zoom-in-50 duration-200" />
                    )}
                    {indeterminate && (
                        <Minus size={14} className="text-white stroke-[3px] animate-in zoom-in-50 duration-200" />
                    )}
                </div>
            </div>
            {label && (
                <span
                    className={`text-xs sm:text-sm leading-tight transition-colors ${checked ? 'text-slate-900 font-semibold' : 'text-slate-700 font-medium'}`}
                >
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </span>
            )}
        </label>
    );
}
