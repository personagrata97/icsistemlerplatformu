import React, { useId } from 'react';
import FieldLabel from './FieldLabel';
import type { KapaliNeden } from '@/lib/kapali';

export interface RadioOption {
    value: string;
    label: React.ReactNode;
    description?: React.ReactNode;
    /** Seçenek kapalıysa nedeni, açıklamanın yerine yazar */
    disabled?: KapaliNeden;
}

interface RadioGroupProps {
    name?: string;
    options: RadioOption[];
    value: string;
    onChange: (value: string) => void;
    label?: string;
    required?: boolean;
    direction?: 'horizontal' | 'vertical';
    /** Her seçenek kendi kutusunda; açıklaması uzun seçenekler için. Sayı, yan yana kaç kutu olduğudur. */
    kart?: boolean | 3;
    className?: string;
}

export default function RadioGroup({
    name,
    options,
    value,
    onChange,
    label,
    required,
    direction = 'vertical',
    kart = false,
    className = ''
}: RadioGroupProps) {
    const kimlik = useId();
    return (
        <div className={`space-y-2 ${className}`}>
            {label && <FieldLabel label={label} required={required} />}
            <div className={kart ? `grid grid-cols-1 ${kart === 3 ? 'gap-2 sm:grid-cols-3' : 'gap-3 sm:grid-cols-2'}` : `flex ${direction === 'horizontal' ? 'flex-row flex-wrap gap-x-6 gap-y-2' : 'flex-col gap-2'}`}>
                {options.map((option) => (
                    <label
                        key={option.value}
                        className={`flex items-start gap-3 select-none ${kart ? `rounded-xl border ${kart === 3 ? 'p-3' : 'p-3.5'} transition-colors ${value === option.value ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-slate-300'}` : ''} ${
                            option.disabled ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                    >
                        <input
                            type="radio"
                            name={name ?? kimlik}
                            value={option.value}
                            checked={value === option.value}
                            onChange={() => !option.disabled && onChange(option.value)}
                            disabled={!!option.disabled}
                            className="mt-0.5 h-4 w-4 shrink-0 cursor-[inherit] accent-primary"
                        />
                        <div className="flex flex-col">
                            <span className={`text-sm font-medium ${option.disabled ? 'text-slate-500' : 'text-slate-900'}`}>{option.label}</span>
                            {(option.disabled || option.description) && (
                                <div className="text-xs text-slate-500">{option.disabled || option.description}</div>
                            )}
                        </div>
                    </label>
                ))}
            </div>
        </div>
    );
}
