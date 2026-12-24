'use client';

import { useCallback, useEffect, useState } from 'react';
import BilgilerimFormu from '@/components/profile/BilgilerimFormu';
import KisiKarti from '@/components/profile/KisiKarti';
import { useToast } from '@/components/Toast';
import LoadingState from '@/components/ui/LoadingState';
import { getUserErrorMessage } from '@/lib/error-utils';
import { profileApi, type Bilgilerim } from '@/lib/profile-api';

export default function BilgilerimSayfasi() {
    const { showToast } = useToast();
    const [kisi, setKisi] = useState<Bilgilerim | null>(null);
    const yukle = useCallback(async () => {
        try { setKisi(await profileApi.bilgilerim()); } catch (e) { showToast(getUserErrorMessage(e, 'Bilgileriniz okunamadı.'), 'error'); }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    if (!kisi) return <LoadingState message="Yükleniyor..." />;
    return (
        <div className="space-y-6">
            <KisiKarti kisi={kisi} />
            <BilgilerimFormu key={kisi.phoneNumber} kisi={kisi} onKaydedildi={yukle} yalnizIletisim />
        </div>
    );
}
