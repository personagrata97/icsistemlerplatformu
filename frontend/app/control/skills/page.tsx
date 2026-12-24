'use client';

import React from 'react';
import PageTabs from '@/components/shared/PageTabs';
import YetkinlikMatrisi from '@/components/shared/YetkinlikMatrisi';
import PageHeader from '@/components/ui/PageHeader';

export default function KontrolYetkinlikleri() {
    return (
        <div className="space-y-6">
            <PageHeader title="Yetkinlik Matrisi" subtitle="Ekibin yetkinlik düzeyi ve geliştirilmesi gereken alanlar" />
            <PageTabs sekmeler="kontrolEkibi" />
            <YetkinlikMatrisi modul="control" yonetimYetkisi="CONTROL:STAFF_MANAGE" />
        </div>
    );
}
