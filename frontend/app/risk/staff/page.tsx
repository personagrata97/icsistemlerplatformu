'use client';

import React from 'react';
import EkipListesi from '@/components/shared/EkipListesi';
import PageHeader from '@/components/ui/PageHeader';

export default function RiskEkibi() {
    return (
        <div className="space-y-6">
            <PageHeader title="Risk Ekibi" subtitle="Risk yönetiminde görevli personel, sertifikaları ve eğitimleri" />
            <EkipListesi modul="risk" yonetimYetkisi="RISK:STAFF_MANAGE" />
        </div>
    );
}
