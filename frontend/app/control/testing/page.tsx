'use client';

import React from 'react';
import ControlTestingSection from '@/components/control/ControlTestingSection';

function ControlTestingPageContent() {
    return (
        <div className="space-y-6">
            <ControlTestingSection />
        </div>
    );
}

export default function ControlTestingPage() {
    return (
        <ControlTestingPageContent />
    );
}
