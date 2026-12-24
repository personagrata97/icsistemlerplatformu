'use client';

import EkipListesi from '@/components/shared/EkipListesi';
import PageTabs from '@/components/shared/PageTabs';

export default function RiskEkibi() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="riskEkibi" />
            <EkipListesi modul="risk" />
        </div>
    );
}
