'use client';

import EkipListesi from '@/components/shared/EkipListesi';
import PageTabs from '@/components/shared/PageTabs';

export default function DenetimEkibi() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="denetimEkibi" />
            <EkipListesi modul="audit" />
        </div>
    );
}
