import React from 'react';
import FieldLabel from './FieldLabel';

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
            <FieldLabel label={label} required={required} error={!!error} />
            {children}
            {error && <span className="text-xs font-medium text-rose-500 mt-1">{error}</span>}
        </div>
    );
};

export default FormField;
