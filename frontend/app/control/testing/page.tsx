'use client';
import PageHeader from '@/components/ui/PageHeader';

import React from 'react';
import ControlTestingSection from '@/components/control/ControlTestingSection';

function ControlTestingPageContent() {
    return (
        <div className="space-y-6">
            <PageHeader title="Kontrol Testleri" subtitle="Tasarım ve işletim etkinlik testlerinin yürütülmesi, kanıt toplanması ve değerlendirilmesi" />
            <ControlTestingSection />
        </div>
    );
}

export default function ControlTestingPage() {
    return (
        <ControlTestingPageContent />
    );
}
