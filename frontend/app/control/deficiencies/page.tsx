'use client';

import React from 'react';
import ControlDeficienciesSection from '@/components/control/ControlDeficienciesSection';

function ControlDeficienciesPageContent() {
    return (
        <div className="space-y-6">
            <ControlDeficienciesSection />
        </div>
    );
}

export default function ControlDeficienciesPage() {
    return (
        <ControlDeficienciesPageContent />
    );
}
