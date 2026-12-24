'use client';

import EkipListesi from '@/components/shared/EkipListesi';
import PageTabs from '@/components/shared/PageTabs';

export default function UyumEkibi() {
    return (
        <div className="space-y-6">
            <PageTabs sekmeler="uyumEkibi" />
            <EkipListesi modul="sanction" />
        </div>
    );
}
