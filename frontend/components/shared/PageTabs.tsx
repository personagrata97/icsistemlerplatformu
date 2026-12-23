'use client';

import { usePathname, useRouter } from 'next/navigation';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { SAYFA_SEKMELERI } from '@/lib/navigation';

/** Ayrı sayfalara bölünmüş bir konunun sekmeleri */
export default function PageTabs({ sekmeler }: { sekmeler: keyof typeof SAYFA_SEKMELERI }) {
    const pathname = usePathname() || '';
    const router = useRouter();
    return (
        <div className="mb-6">
            <SegmentedTabs tabs={SAYFA_SEKMELERI[sekmeler]} activeTab={pathname} onChange={id => router.push(id)} />
        </div>
    );
}
