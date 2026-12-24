'use client';
import PageHeader from '@/components/ui/PageHeader';

import React from 'react';
import ControlDeficienciesSection from '@/components/control/ControlDeficienciesSection';

function ControlDeficienciesPageContent() {
    return (
        <div className="space-y-6">
            <PageHeader title="Eksiklik Takibi" subtitle="Testlerde görülen eksiklikler, aksiyonları ve kapanışları" />
            <ControlDeficienciesSection />
        </div>
    );
}

export default function ControlDeficienciesPage() {
    return (
        <ControlDeficienciesPageContent />
    );
}
