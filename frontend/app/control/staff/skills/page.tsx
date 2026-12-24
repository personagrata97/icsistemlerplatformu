'use client';

import React from 'react';
import PageTabs from '@/components/shared/PageTabs';
import YetkinlikMatrisi from '@/components/shared/YetkinlikMatrisi';

export default function KontrolYetkinlikleri() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="kontrolEkibi" />
            <YetkinlikMatrisi modul="control" yonetimYetkisi="CONTROL:STAFF_MANAGE" />
        </div>
    );
}
