import React from 'react';
import { kimNeZaman } from '@/lib/format-utils';
import type { UyumNotu } from '@/lib/yaptirim';

/** Eşleşme ve müşteri incelemesinde yazılan gerekçeler, yeniden eskiye */
export default function NotListesi({ baslik, notlar }: { baslik: string; notlar: UyumNotu[] }) {
    if (!notlar.length) return null;
    return (
        <section className="space-y-3">
            <p className="text-sm font-bold text-slate-800">{baslik}</p>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {notlar.map(n => (
                    <li key={n.id} className="space-y-1 p-4">
                        <p className="text-xs text-slate-500">{n.islem && <span className="font-semibold text-slate-700">{n.islem} · </span>}{kimNeZaman(n.yazan, n.created_at)}</p>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{n.metin}</p>
                    </li>
                ))}
            </ul>
        </section>
    );
}
