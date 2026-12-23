'use client';
import PageHeader from '@/components/ui/PageHeader';

import React from 'react';
import ControlDeficienciesSection from '@/components/control/ControlDeficienciesSection';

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
        <ControlDeficienciesPageContent />
    );
}
