'use client';

import React, { useCallback, useState } from 'react';
import ConfirmModal from '@/components/ConfirmModal';
import { ApiError } from '@/lib/error-utils';

export interface CakismaKabulu { allowParallel?: boolean; allowCapacityOverlap?: boolean }

const CAKISMALAR: Record<string, { baslik: string; kabul: keyof CakismaKabulu }> = {
    PARALEL_DENETIM: { baslik: 'Birimde Süren Denetim Var', kabul: 'allowParallel' },
    TAKVIM_CAKISMASI: { baslik: 'Takvim Çakışması', kabul: 'allowCapacityOverlap' },
};

/**
 * Sunucunun "bilerek devam edilebilir" dediği çakışmalarda kullanıcıya sorar ve onaylarsa isteği yineler.
 * Vazgeçilirse null döner; başka her hata çağırana ulaşır.
 */
export default function useCakismaOnayi() {
    const [soru, setSoru] = useState<{ baslik: string; mesaj: string; cevapla: (devam: boolean) => void } | null>(null);

    const calistir = useCallback(async <T,>(is: (kabul: CakismaKabulu) => Promise<T>): Promise<T | null> => {
        const kabul: CakismaKabulu = {};
        for (;;) {
            try {
                return await is(kabul);
            } catch (e) {
                const cakisma = e instanceof ApiError ? CAKISMALAR[e.code ?? ''] : undefined;
                if (!cakisma || kabul[cakisma.kabul]) throw e;
                const devam = await new Promise<boolean>(cevapla => setSoru({ baslik: cakisma.baslik, mesaj: (e as ApiError).message, cevapla }));
                setSoru(null);
                if (!devam) return null;
                kabul[cakisma.kabul] = true;
            }
        }
    }, []);

    const pencere = soru && (
        <ConfirmModal
            isOpen title={soru.baslik} message={soru.mesaj} confirmText="Yine de Kaydet" type="warning"
            onConfirm={() => soru.cevapla(true)} onClose={() => soru.cevapla(false)}
        />
    );
    return { calistir, pencere };
}
