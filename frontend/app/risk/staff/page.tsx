'use client';

import React from 'react';
import EkipListesi from '@/components/shared/EkipListesi';

export default function RiskEkibi() {
    return (
        <div className="space-y-6">
            <EkipListesi modul="risk" yonetimYetkisi="RISK:STAFF_MANAGE" />
        </div>
    );
}
