'use client';

import React from 'react';
import EkipListesi from '@/components/shared/EkipListesi';
import PageTabs from '@/components/shared/PageTabs';

export default function KontrolEkibi() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="kontrolEkibi" />
            <EkipListesi modul="control" yonetimYetkisi="CONTROL:STAFF_MANAGE" />
        </div>
    );
}
