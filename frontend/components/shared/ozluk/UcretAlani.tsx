'use client';

import { useState } from 'react';
import MoneyInput from '@/components/ui/MoneyInput';
import RadioGroup from '@/components/ui/RadioGroup';
import { EGITIM } from '@/lib/egitim-api';
import { formatMoney } from '@/lib/format-utils';

/** Kayıttaki ücretin alana yazılan biçimi. Ücreti hiç sorulmamış eski kayıtta seçim boş gelir. */
export const ucretMetni = (n: number | null | undefined) => (n == null ? null : String(n));
/** Ücret yazılmadan form gönderilemez. */
export const ucretEksik = (deger: string | null, soru = 'Şirketin ücret ödeyip ödemediğini') => (deger === null ? `${soru} seçin.` : deger === '' && 'Ücreti yazın.');
/** Listelerde ve ayrıntıda ücret: ödenen tutar, yoksa tahmini */
export const ucretYaz = (e: { tahminiUcret: number | null; ucret: number | null }) => { const n = e.ucret ?? e.tahminiUcret; return n === null ? '-' : n === 0 ? 'Yok' : formatMoney(n); };

/** Ayrıntıda tahmini ve ödenen ücret. Tahminle ödenen farklıysa farkı da yazar. */
export function ucretSatirlari(e: { status: string; tahminiUcret: number | null; ucret: number | null }) {
    if (e.ucret === null) return e.tahminiUcret === null ? [] : [{ label: 'Tahmini Ücret', value: ucretYaz(e) }];
    if (e.status === EGITIM.IPTAL) return [{ label: 'İade Alınamayan Ücret', value: ucretYaz(e) }];
    const fark = e.tahminiUcret === null ? 0 : e.ucret - e.tahminiUcret;
    return [
        ...(fark ? [{ label: 'Tahmini Ücret', value: ucretYaz({ tahminiUcret: e.tahminiUcret, ucret: null }) }] : []),
        { label: 'Ödenen Ücret', value: fark ? <>{formatMoney(e.ucret)} <span className={fark > 0 ? 'text-amber-600' : 'text-slate-500'}>({formatMoney(Math.abs(fark))} {fark > 0 ? 'fazla' : 'az'})</span></> : ucretYaz(e) },
    ];
}

/** Şirketin eğitim için ödeyeceği ya da ödediği tutar. Değer "0" ise ücret yoktur, null ise henüz seçilmemiştir. */
export default function UcretAlani({ soru, etiket, deger, onDegis, aciklama = 'KDV dahil. Yol ve konaklama bu tutara girmez.' }: { soru: string; etiket: string; deger: string | null; onDegis: (deger: string) => void; aciklama?: string }) {
    // Tutar yazılırken "0,5" gibi ara değerler seçimi değiştirmesin.
    const [var_, setVar] = useState(deger === null ? '' : Number(deger) === 0 && deger !== '' ? 'YOK' : 'VAR');
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <RadioGroup required label={soru} direction="horizontal" value={var_} onChange={v => { setVar(v); onDegis(v === 'YOK' ? '0' : ''); }} options={[{ value: 'VAR', label: 'Evet' }, { value: 'YOK', label: 'Hayır' }]} />
            {var_ === 'VAR' && <MoneyInput label={etiket} required helperText={aciklama} value={deger ?? ''} onChange={e => onDegis(e.target.value)} />}
        </div>
    );
}
