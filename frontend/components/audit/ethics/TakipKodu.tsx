import React from 'react';
import KopyalaDugmesi from '@/components/ui/KopyalaDugmesi';

/** Bir kez gösterilen takip kodu */
export default function TakipKodu({ kod, aciklama }: { kod: string; aciklama: string }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-xs font-semibold text-slate-500">Takip Kodu</p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <span className="select-all break-all text-xl font-bold tabular-nums tracking-wide text-primary">{kod}</span>
                <KopyalaDugmesi yazili deger={kod} ad="Takip kodu" />
            </div>
            <p className="mt-3 text-sm text-slate-600">{aciklama}</p>
        </div>
    );
}
