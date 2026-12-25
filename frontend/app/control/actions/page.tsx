'use client';

import React, { Suspense } from 'react';
import AksiyonTakibi from '@/components/shared/aksiyon/AksiyonTakibi';
import CodeBadge from '@/components/ui/CodeBadge';
import LoadingState from '@/components/ui/LoadingState';
import { kontrolApi } from '@/lib/control-api';
import { eksiklikKaydi, KONTROL_AKSIYON_KURALLARI } from '@/lib/kontrol-aksiyon-kurallari';

export default function KontrolAksiyonlariSayfasi() {
    return (
        <div className="space-y-6">
            <Suspense fallback={<LoadingState message="Aksiyonlar yükleniyor..." />}>
                <AksiyonTakibi
                    oku={kontrolApi.aksiyonlar}
                    kurallar={KONTROL_AKSIYON_KURALLARI}
                    kayit={a => eksiklikKaydi(a.eksiklik)}
                    kayitSutunu={{ header: 'Eksiklik No', width: '150px', render: a => <CodeBadge code={a.eksiklik.code} /> }}
                    aranan={['aksiyon', 'eksiklik', 'birim', 'sorumlu']}
                    bosMetin="Birimlerin kabul edilen aksiyon planları burada izlenir."
                />
            </Suspense>
        </div>
    );
}
