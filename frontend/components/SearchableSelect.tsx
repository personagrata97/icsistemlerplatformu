'use client';

import React, { useMemo } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';

interface Option {
    value: string;
    label: string;
    subLabel?: string;
}

interface SearchableSelectProps {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    label?: string;
    className?: string;
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Seçiniz...',
    label,
    className = ''
}) => {
    const mappedOptions = useMemo(() => {
        return (options || []).map(opt => ({
            value: opt.value,
            label: opt.label,
            subtitle: opt.subLabel
        }));
    }, [options]);

    return (
        <CustomSelect
            label={label}
            value={value}
            onChange={(val) => onChange(val as string)}
            options={mappedOptions}
            placeholder={placeholder}
            showSearch={true}
            className={className}
        />
    );
};

export default SearchableSelect;
