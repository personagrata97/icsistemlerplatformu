'use client';
import PageHeader from '@/components/ui/PageHeader';

import React from 'react';
import ControlDeficienciesSection from '@/components/control/ControlDeficienciesSection';
import RequireRole from '@/components/auth/RequireRole';

function ControlDeficienciesPageContent() {
    return (
        <div className="space-y-6">
            <PageHeader title="Eksiklik Takibi" subtitle="Kontrol testlerinde tespit edilen yetersizlikler, aksiyon planları ve kapatma süreçleri" />
            <ControlDeficienciesSection />
        </div>
    );
}

export default function ControlDeficienciesPage() {
    return (
        <RequireRole allowedRoles={['ADMIN', 'CONTROL_ADMIN', 'CONTROL_OFFICER', 'CONTROL_MANAGER', 'COMPLIANCE_ADMIN', 'KONTROL_UZMANI', 'KONTROL_YONETICISI', 'BIRIM_KULLANICISI', 'SUPER_ADMIN']}>
            <ControlDeficienciesPageContent />
        </RequireRole>
    );
}
