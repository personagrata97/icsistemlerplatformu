'use client';

import { usePathname, useRouter } from 'next/navigation';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { useAuth } from '@/context/AuthContext';
import { modulBul, SAYFA_SEKMELERI, sayfaYetkisi } from '@/lib/navigation';

/** Ayrı sayfalara bölünmüş bir konunun sekmeleri; kullanıcının açamayacağı sayfanın sekmesi gösterilmez. */
export default function PageTabs({ sekmeler }: { sekmeler: keyof typeof SAYFA_SEKMELERI }) {
    const pathname = usePathname() || '';
    const router = useRouter();
    const { yetkili } = useAuth();
    const gorunen = SAYFA_SEKMELERI[sekmeler].filter(s => yetkili(...sayfaYetkisi(modulBul(s.id), s.id)));
    return (
        <div className="mb-6">
            <SegmentedTabs tabs={gorunen} activeTab={pathname} onChange={id => router.push(id)} />
        </div>
    );
}
