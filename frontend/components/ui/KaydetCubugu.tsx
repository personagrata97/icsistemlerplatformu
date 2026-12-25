import React from 'react';
import Button from './Button';

/** Uzun formlarda değişiklik yapılınca altta beliren kaydetme çubuğu */
export default function KaydetCubugu({ bekliyor, onVazgec, onKaydet }: { bekliyor: boolean; onVazgec: () => void; onKaydet: () => void }) {
    return (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
            <span className="text-sm font-semibold text-slate-700">Kaydedilmemiş değişiklik var</span>
            <div className="ml-auto flex items-center gap-2.5">
                <Button variant="secondary" disabled={bekliyor} onClick={onVazgec}>Vazgeç</Button>
                <Button onClick={onKaydet} isLoading={bekliyor}>Kaydet</Button>
            </div>
        </div>
    );
}
