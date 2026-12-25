'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import EslesmeListesi from '@/components/sanction/EslesmeListesi';
import LoadingState from '@/components/ui/LoadingState';

export default function TaramaSonuclariSayfasi() {
    return <Suspense fallback={<LoadingState message="Eşleşmeler yükleniyor..." />}><TaramaSonuclari /></Suspense>;
}

function TaramaSonuclari() {
    const adres = useSearchParams();
    return <EslesmeListesi durum={adres.get('durum')?.split(',')} kayit={adres.get('kayit') ?? undefined} />;
}
