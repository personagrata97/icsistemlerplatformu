'use client';

import React, { Suspense } from 'react';
import AksiyonTakibi from '@/components/shared/aksiyon/AksiyonTakibi';
import LoadingState from '@/components/ui/LoadingState';
import PageHeader from '@/components/ui/PageHeader';
import { riskApi } from '@/lib/risk-api';
import { RISK_AKSIYON_KURALLARI, uyariKaydi } from '@/lib/risk-uyari-kurallari';

export default function RiskActionsPage() {
    return (
        <div className="space-y-6">
            <PageHeader title="Aksiyon Takibi" subtitle="Risk uyarıları için birimlerin aksiyonları, terminleri ve belgeleri" />
            <Suspense fallback={<LoadingState message="Aksiyonlar yükleniyor..." />}>
                <AksiyonTakibi
                    oku={riskApi.getAlertActions}
                    kurallar={RISK_AKSIYON_KURALLARI}
                    kayit={a => uyariKaydi(a.uyari)}
                    kayitSutunu={{ header: 'Gösterge', width: '220px', align: 'left', render: a => <span className="block min-w-[180px] text-sm text-slate-700">{a.uyari.kpi.aciklama}</span> }}
                    aramaMetni="Aksiyon, gösterge, birim ya da sorumlu ara..."
                    bosMetin="Risk uyarılarına aksiyon eklendikçe burada listelenir."
                />
            </Suspense>
        </div>
    );
}
