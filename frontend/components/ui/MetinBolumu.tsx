import React from 'react';

/** Kayıt sayfalarında başlıklı düz metin: tespit, birimin yanıtı, kapanış gerekçesi */
export default function MetinBolumu({ baslik, alt, children }: { baslik: string; alt?: React.ReactNode; children: React.ReactNode }) {
    if (!children) return null;
    return (
        <section className="space-y-1">
            <p className="text-sm font-bold text-slate-800">{baslik}</p>
            {alt && <p className="text-xs text-slate-500">{alt}</p>}
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{children}</p>
        </section>
    );
}
