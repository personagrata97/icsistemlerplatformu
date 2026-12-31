import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import FormInput, { FormInputProps } from './FormInput';

export interface MoneyInputProps extends Omit<FormInputProps, 'rightIcon' | 'type' | 'value' | 'defaultValue' | 'step' | 'min' | 'max'> {
    currency?: string;
    /** Sayı ya da noktalı ondalık metin ("45300.5"); onChange de değeri bu biçimde verir. */
    value?: string | number | null;
    /** Zarar gibi eksi yazılabilen tutarlar */
    eksiOlabilir?: boolean;
}

/** "45300.5" → "45.300,5" */
const yaz = (ham: string) => {
    const [tam, kurus] = ham.split('.');
    return tam.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (kurus === undefined ? '' : `,${kurus}`);
};
/** "45.300,50" → "45300.50"; yapıştırılan "45300.50" de tutar olarak anlaşılır. */
const oku = (metin: string, yapistirma: boolean, eksiOlabilir: boolean): string => {
    if (eksiOlabilir && metin.trim().startsWith('-')) return `-${oku(metin.trim().slice(1), yapistirma, false)}`;
    const noktali = yapistirma && /^\s*\d+\.\d{1,2}\s*$/.test(metin);
    const [tam, ...kalan] = (noktali ? metin.replace('.', ',') : metin).replace(/[^\d,]/g, '').split(',');
    if (!tam && kalan.length === 0) return '';
    return (tam.replace(/^0+(?=\d)/, '') || '0') + (kalan.length ? `.${kalan.join('').slice(0, 2)}` : '');
};

/** Tutar alanı: yazarken binlik ayraç konur, kuruş virgülle yazılır. */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(({ currency = 'TL', value, onChange, eksiOlabilir = false, ...props }, ref) => {
    const alan = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => alan.current as HTMLInputElement);
    const [taslak, setTaslak] = useState<string | null>(null);
    /** İmlecin sağında kalan karakter sayısı; ayraç eklenince imleç yerinde kalır. */
    const imlec = useRef<number | null>(null);
    const gelen = value === null || value === undefined ? '' : String(value);
    // Yazılmakta olan "45300." ya da "45300.0" dışarıdan "45300" gelse de korunur.
    const ham = taslak !== null && (taslak === '-' ? gelen === '' : Number(taslak || NaN) === Number(gelen || NaN)) ? taslak : gelen.replace(/(\.\d)$/, '$10');
    const metin = ham === '-' ? '-' : Number.isNaN(Number(ham)) ? '' : yaz(ham);

    useLayoutEffect(() => {
        if (imlec.current === null || !alan.current) return;
        const yer = Math.max(0, alan.current.value.length - imlec.current);
        alan.current.setSelectionRange(yer, yer);
        imlec.current = null;
    }, [metin]);

    return (
        <FormInput
            {...props}
            ref={alan}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            rightIcon={<span className="text-xs font-semibold text-slate-400">{currency}</span>}
            inputClassName="tabular-nums"
            value={metin}
            onBlur={e => {
                setTaslak(null);
                props.onBlur?.(e);
            }}
            onChange={e => {
                const yeni = oku(e.target.value, Math.abs(e.target.value.length - metin.length) > 1, eksiOlabilir);
                imlec.current = e.target.value.length - (e.target.selectionStart ?? e.target.value.length);
                setTaslak(yeni);
                onChange?.({ ...e, target: { name: e.target.name, value: yeni.replace(/[.-]$/, '') } } as React.ChangeEvent<HTMLInputElement>);
            }}
        />
    );
});

MoneyInput.displayName = 'MoneyInput';

export default MoneyInput;
