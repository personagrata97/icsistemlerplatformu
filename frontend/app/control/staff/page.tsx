'use client';

import React from 'react';
import EkipListesi from '@/components/shared/EkipListesi';
import PageTabs from '@/components/shared/PageTabs';
import PageHeader from '@/components/ui/PageHeader';

export default function KontrolEkibi() {
    return (
        <div className="space-y-6">
            <PageHeader title="İç Kontrol Ekibi" subtitle="İç kontrolde görevli personel, sertifikaları ve eğitimleri" />
            <PageTabs sekmeler="kontrolEkibi" />
            <EkipListesi modul="control" yonetimYetkisi="CONTROL:STAFF_MANAGE" />
        </div>
    );
}
