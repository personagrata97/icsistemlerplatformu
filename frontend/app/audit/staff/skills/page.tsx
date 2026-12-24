'use client';

import React from 'react';
import PageTabs from '@/components/shared/PageTabs';
import YetkinlikMatrisi from '@/components/shared/YetkinlikMatrisi';
import PageHeader from '@/components/ui/PageHeader';

export default function DenetimYetkinlikleri() {
    return (
        <div className="space-y-6">
            <PageHeader title="Yetkinlik Matrisi" subtitle="Ekibin yetkinlik düzeyi ve geliştirilmesi gereken alanlar" />
            <PageTabs sekmeler="denetimEkibi" />
            <YetkinlikMatrisi modul="audit" yonetimYetkisi="AUDIT:STAFF_MANAGE" />
        </div>
    );
}
