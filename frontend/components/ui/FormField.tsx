import React from 'react';

type FormFieldProps = {
    label: string;
    required?: boolean;
    children: React.ReactNode;
    error?: string;
    className?: string;
};

const FormField: React.FC<FormFieldProps> = ({ label, required, children, error, className = '' }) => {
    return (
        <div className={`flex flex-col w-full ${className}`}>
            <label title={label} className={`block text-xs font-semibold leading-5 min-h-[20px] mb-1.5 ${error ? 'text-rose-600' : 'text-slate-700'}`}>
                {label}
                {required && !label.trim().endsWith('*') && <span className="text-rose-500 ml-0.5">*</span>}
            </label>
            {children}
            {error && <span className="text-xs font-medium text-rose-500 mt-1">{error}</span>}
        </div>
    );
};

export default FormField;
