'use client';

import React from 'react';
import PageTabs from '@/components/shared/PageTabs';
import YetkinlikMatrisi from '@/components/shared/YetkinlikMatrisi';

export default function DenetimYetkinlikleri() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="denetimEkibi" />
            <YetkinlikMatrisi modul="audit" yonetimYetkisi="AUDIT:STAFF_MANAGE" />
        </div>
    );
}
