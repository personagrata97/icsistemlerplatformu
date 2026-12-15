'use client';

import React, { useMemo } from 'react';
import { AuditStaff } from '@/lib/audit-api';
import CustomSelect from '@/components/ui/CustomSelect';

interface StaffMultiSelectProps {
    staffList: AuditStaff[];
    selectedIds: string[];
    onChange: (ids: string[]) => void;
    label?: string;
    placeholder?: string;
    disabledIds?: string[];
}

const StaffMultiSelect: React.FC<StaffMultiSelectProps> = ({
    staffList,
    selectedIds,
    onChange,
    label = 'Müfettişler',
    placeholder = 'Müfettiş Seçiniz...',
    disabledIds = []
}) => {
    const options = useMemo(() => {
        return (staffList || [])
            .filter(s => !s.status || s.status === 'Aktif')
            .map(staff => ({
                value: staff.id,
                label: staff.name || (staff as any).displayName || 'Personel',
                subtitle: (staff as any).role || staff.title || undefined,
                disabled: disabledIds.includes(staff.id)
            }));
    }, [staffList, disabledIds]);

    return (
        <div className="form-group">
            <CustomSelect
                label={label ? `${label} (${selectedIds.length})` : undefined}
                value={selectedIds}
                onChange={(val) => onChange(Array.isArray(val) ? val : [])}
                options={options}
                placeholder={placeholder}
                isMulti={true}
                showSearch={true}
            />
            <p className="text-xs text-gray-400 mt-1">Listeden birden fazla personel seçebilirsiniz.</p>
        </div>
    );
};

export default StaffMultiSelect;
