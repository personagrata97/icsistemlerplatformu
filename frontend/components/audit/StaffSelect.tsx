'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { auditApi, AuditStaff } from '@/lib/audit-api';
import CustomSelect from '@/components/ui/CustomSelect';

interface StaffSelectProps {
    value: string | string[];
    onChange: (value: string | string[]) => void;
    label?: string;
    placeholder?: string;
    isMulti?: boolean;
    filterRole?: string | string[];
    excludeIds?: string[];
    disabled?: boolean;
    required?: boolean;
}

const StaffSelect: React.FC<StaffSelectProps> = ({
    value,
    onChange,
    label,
    placeholder = 'Personel seçiniz...',
    isMulti = false,
    filterRole,
    excludeIds = [],
    disabled = false,
    required = false,
}) => {
    const [staffList, setStaffList] = useState<AuditStaff[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        let mounted = true;
        const loadStaff = async () => {
            try {
                setLoading(true);
                const data = await auditApi.getStaff({ pageSize: 500 });
                if (!mounted) return;
                setStaffList(Array.isArray(data) ? data : (data?.items || data?.data || []));
            } catch (error) {
                console.error('Staff loading failed', error);
            } finally {
                if (mounted) setLoading(false);
            }
        };
        loadStaff();
        return () => {
            mounted = false;
        };
    }, []);

    const options = useMemo(() => {
        return staffList
            .filter(staff => {
                if ((staff as any).active === false || (staff.status && staff.status !== 'Aktif')) return false;
                if (filterRole) {
                    const roles = Array.isArray(filterRole) ? filterRole : [filterRole];
                    const staffTitle = staff.title || '';
                    if (!roles.some(r => staffTitle.includes(r))) return false;
                }
                if (excludeIds.includes(staff.id)) return false;
                return true;
            })
            .map(staff => ({
                value: staff.id,
                label: staff.name || (staff as any).displayName || 'Personel',
                subtitle: staff.title || undefined,
            }));
    }, [staffList, filterRole, excludeIds]);

    return (
        <CustomSelect
            label={label}
            value={value}
            onChange={onChange}
            options={options}
            placeholder={loading ? 'Personel yükleniyor...' : placeholder}
            isMulti={isMulti}
            showSearch={true}
            disabled={disabled || loading}
            required={required}
        />
    );
};

export default StaffSelect;
