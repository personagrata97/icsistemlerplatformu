'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { List, FileSignature, Clock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';

export default function FindingsTabs() {
    const pathname = usePathname();
    const router = useRouter();
    const { hasRole } = useAuth();
    const isAuditUnit = hasRole('AUDIT_UNIT');

    const allTabs = [
        { id: '/audit/findings', label: 'Tüm Bulgular', icon: List },
        { id: '/audit/conciliation', label: 'Tebliğ ve Mutabakat', icon: FileSignature },
        { id: '/audit/follow-up', label: 'Aksiyon Takip', icon: Clock }
    ];

    const tabs = isAuditUnit
        ? allTabs.filter(tab => tab.id === '/audit/conciliation')
        : allTabs;

    const activeTab = tabs.find(t => pathname === t.id || pathname.startsWith(t.id + '/'))?.id || tabs[0]?.id || '/audit/findings';

    return (
        <div className="mb-6">
            <PageToolbar
                noSearch={true}
                leftActions={
                    <SegmentedTabs
                        tabs={tabs}
                        activeTab={activeTab}
                        onChange={(id) => router.push(id)}
                    />
                }
            />
        </div>
    );
}
