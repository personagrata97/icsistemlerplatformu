'use client';

import React, { Suspense } from 'react';
import type { AksiyonKurallari } from '@/components/shared/aksiyon/AksiyonPenceresi';
import AksiyonTakibi from '@/components/shared/aksiyon/AksiyonTakibi';
import PageTabs from '@/components/shared/PageTabs';
import CodeBadge from '@/components/ui/CodeBadge';
import LoadingState from '@/components/ui/LoadingState';
import PageHeader from '@/components/ui/PageHeader';
import { auditApi } from '@/lib/audit-api';
import { SONUCLANMIS } from '@/lib/finding-status';

const KURALLAR: AksiyonKurallari = {
    kararYetkisi: 'AUDIT:FINDING_SUPERVISE',
    kararVer: auditApi.updateFollowUpStatus,
    yenidenAcma: 'Aksiyon yeniden açılır, doğrulamadaki bulgu takibe döner.',
};

export default function FollowUpPage() {
    return (
        <div className="space-y-6">
            <PageHeader title="Aksiyon Takibi" subtitle="Birimlerin bulgular için bildirdiği aksiyonlar, terminleri ve belgeleri" />
            <PageTabs sekmeler="bulgular" />
            <Suspense fallback={<LoadingState message="Aksiyonlar yükleniyor..." />}>
                <AksiyonTakibi
                    oku={auditApi.getFollowUpActions}
                    kurallar={KURALLAR}
                    kayit={a => ({
                        tur: 'Bulgu', ad: [a.finding.code, a.finding.title].filter(Boolean).join(' - '), birim: a.finding.department,
                        sonuclandi: SONUCLANMIS.includes(a.finding.status), adres: `/audit/findings/${a.findingId}`,
                    })}
                    kayitSutunu={{ header: 'Bulgu', width: '150px', render: a => (a.finding.code ? <CodeBadge code={a.finding.code} /> : '-') }}
                    aramaMetni="Aksiyon, bulgu, birim ya da sorumlu ara..."
                    bosMetin="Birimler bulgulara yanıt verdikçe aksiyonlar burada listelenir."
                />
            </Suspense>
        </div>
    );
}
