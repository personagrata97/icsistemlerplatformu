import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addMonths, addYears, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, isValid, parseISO, setMonth, setYear, startOfMonth, startOfWeek } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import { createPortal } from 'react-dom';
import { acilirKonum } from '@/lib/acilir-konum';
import FieldLabel from './FieldLabel';
import { KapaliIpucu } from './Tooltip';
import type { KapaliNeden } from '@/lib/kapali';

export interface DatePickerProps {
    /** YYYY-MM-DD */
    value: string | undefined;
    onChange: (date: string) => void;
    label?: string;
    placeholder?: string;
    className?: string;
    error?: boolean;
    /** Alan kapalıysa nedeni, üzerine gelince görünür */
    disabled?: KapaliNeden;
    /** Başka bir işlem sürerken kapalı */
    bekle?: boolean;
    id?: string;
    required?: boolean;
}

const EN = 288;
const GUNLER = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
const AYLAR = Array.from({ length: 12 }, (_, i) => format(new Date(2024, i, 1), 'LLLL', { locale: tr }));
const YIL_SAYISI = 12;

const okunan = (deger?: string) => {
    if (!deger) return null;
    const gun = parseISO(deger);
    return isValid(gun) ? gun : null;
};

const OK = 'rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900';
const hucre = (secili: boolean, bugun: boolean, soluk = false) => clsx(
    'mx-auto flex items-center justify-center rounded-lg text-sm transition-colors',
    secili ? 'bg-primary font-bold text-white' : bugun ? 'bg-primary/10 font-bold text-primary hover:bg-primary/15' : soluk ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-700 hover:bg-slate-100',
);

/** Sistemdeki tek tarih seçici. Üstteki ay adına tıklanınca aylar, yıla tıklanınca yıllar açılır. */
export default function DatePicker({ value, onChange, label, placeholder = 'Tarih seçin', className, error, disabled: neden, bekle = false, id, required }: DatePickerProps) {
    const disabled = !!neden || bekle;
    const [acik, setAcik] = useState(false);
    const [gorunum, setGorunum] = useState<'gun' | 'ay' | 'yil'>('gun');
    const secili = okunan(value);
    const [ay, setAy] = useState(() => secili ?? new Date());
    const [konum, setKonum] = useState<React.CSSProperties>({ position: 'fixed', visibility: 'hidden' });
    const kap = useRef<HTMLDivElement>(null);
    const alan = useRef<HTMLDivElement>(null);
    const kutu = useRef<HTMLDivElement>(null);

    useEffect(() => { setAy(okunan(value) ?? new Date()); }, [value]);

    const ac = () => {
        if (disabled) return;
        setGorunum('gun');
        setAy(secili ?? new Date());
        setAcik(a => !a);
    };
    const kapat = () => { setAcik(false); alan.current?.focus(); };
    const sec = (gun: Date | null) => { onChange(gun ? format(gun, 'yyyy-MM-dd') : ''); kapat(); };

    useLayoutEffect(() => {
        if (!acik) return;
        const yerlestir = () => { if (alan.current && kutu.current) setKonum(acilirKonum(alan.current, { en: EN, boy: kutu.current.scrollHeight })); };
        const disari = (e: MouseEvent) => { if (!kap.current?.contains(e.target as Node) && !kutu.current?.contains(e.target as Node)) setAcik(false); };
        yerlestir();
        document.addEventListener('mousedown', disari);
        window.addEventListener('scroll', yerlestir, true);
        window.addEventListener('resize', yerlestir);
        return () => {
            document.removeEventListener('mousedown', disari);
            window.removeEventListener('scroll', yerlestir, true);
            window.removeEventListener('resize', yerlestir);
        };
    }, [acik]);

    const kaydir = (yon: 1 | -1) => setAy(a => (gorunum === 'gun' ? addMonths(a, yon) : addYears(a, yon * (gorunum === 'yil' ? YIL_SAYISI : 1))));
    const ilkYil = Math.floor(ay.getFullYear() / YIL_SAYISI) * YIL_SAYISI;
    const bugun = new Date();
    // Altı hafta her ayı kapsar; ay değişince takvimin boyu değişmez.
    const ilkGun = startOfWeek(startOfMonth(ay), { weekStartsOn: 1 });
    const gunler = eachDayOfInterval({ start: ilkGun, end: endOfWeek(endOfMonth(ay), { weekStartsOn: 1 }) });
    while (gunler.length < 42) gunler.push(new Date(ilkGun.getFullYear(), ilkGun.getMonth(), ilkGun.getDate() + gunler.length));

    return (
        <KapaliIpucu neden={!bekle && neden}><div className="relative flex w-full flex-col" ref={kap}>
            {label && <FieldLabel htmlFor={id} label={label} required={required} error={!!error} />}
            {/* Zorunlu alan denetimini tarayıcı yapabilsin diye gizli giriş */}
            <input type="text" id={id} value={value || ''} readOnly required={required} className="sr-only pointer-events-none" tabIndex={-1} aria-hidden="true" />

            <div
                ref={alan} role="button" tabIndex={bekle ? -1 : 0} aria-haspopup="dialog" aria-expanded={acik} aria-disabled={disabled || undefined} aria-label={label ? `${label}: ${secili ? format(secili, 'dd.MM.yyyy') : 'seçilmedi'}` : undefined}
                onClick={e => { e.stopPropagation(); ac(); }}
                onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ac(); }
                    if (e.key === 'Escape' && acik) { e.stopPropagation(); kapat(); }
                }}
                className={clsx(
                    'flex h-[42px] w-full select-none items-center rounded-xl border px-3.5 text-sm font-medium outline-none transition-all duration-200',
                    disabled ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-500' : 'cursor-pointer bg-white',
                    error ? 'border-red-300 text-red-900 hover:border-red-400 focus:border-red-500 focus:ring-4 focus:ring-red-500/10' : !disabled && 'border-slate-200 text-slate-800 hover:border-slate-300 focus:border-primary focus:ring-4 focus:ring-primary/10',
                    acik && !error && !disabled && 'border-primary ring-4 ring-primary/10',
                    className,
                )}
            >
                <CalendarIcon className={clsx('mr-2 h-4 w-4 shrink-0', disabled ? 'text-slate-300' : error ? 'text-red-400' : 'text-slate-400')} />
                <span className={clsx('flex-1 truncate tabular-nums', !secili && 'font-normal text-slate-400')}>{secili ? format(secili, 'dd.MM.yyyy') : placeholder}</span>
            </div>

            {acik && createPortal(
                <div
                    ref={kutu} role="group" aria-label="Takvim" data-ignore-outside-clicks="true" style={{ ...konum, width: EN }}
                    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); kapat(); } }}
                    className="z-[99999] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-xl"
                >
                    <div className="mb-3 flex items-center justify-between">
                        <button type="button" aria-label="Önceki" onClick={() => kaydir(-1)} className={OK}><ChevronLeft className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setGorunum(g => (g === 'gun' ? 'ay' : g === 'ay' ? 'yil' : 'gun'))} className="rounded-lg px-3 py-1 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100">
                            {gorunum === 'gun' ? `${AYLAR[ay.getMonth()]} ${ay.getFullYear()}` : gorunum === 'ay' ? ay.getFullYear() : `${ilkYil} - ${ilkYil + YIL_SAYISI - 1}`}
                        </button>
                        <button type="button" aria-label="Sonraki" onClick={() => kaydir(1)} className={OK}><ChevronRight className="h-4 w-4" /></button>
                    </div>

                    <div className="h-[236px]">
                        {gorunum === 'gun' && <>
                            <div className="mb-1 grid grid-cols-7">{GUNLER.map(g => <span key={g} className="text-center text-2xs font-bold text-slate-400">{g}</span>)}</div>
                            <div className="grid grid-cols-7 gap-y-1">
                                {gunler.map(g => (
                                    <button key={g.toISOString()} type="button" onClick={() => sec(g)} className={clsx('h-8 w-8', hucre(!!secili && isSameDay(g, secili), isToday(g), !isSameMonth(g, ay)))}>{g.getDate()}</button>
                                ))}
                            </div>
                        </>}
                        {gorunum === 'ay' && (
                            <div className="grid h-full grid-cols-3 content-around">
                                {AYLAR.map((ad, i) => (
                                    <button key={ad} type="button" onClick={() => { setAy(a => setMonth(startOfMonth(a), i)); setGorunum('gun'); }} className={clsx('h-10 w-20', hucre(!!secili && secili.getMonth() === i && secili.getFullYear() === ay.getFullYear(), bugun.getMonth() === i && bugun.getFullYear() === ay.getFullYear()))}>{ad}</button>
                                ))}
                            </div>
                        )}
                        {gorunum === 'yil' && (
                            <div className="grid h-full grid-cols-3 content-around">
                                {Array.from({ length: YIL_SAYISI }, (_, i) => ilkYil + i).map(y => (
                                    <button key={y} type="button" onClick={() => { setAy(a => setYear(startOfMonth(a), y)); setGorunum('ay'); }} className={clsx('h-10 w-20 tabular-nums', hucre(secili?.getFullYear() === y, bugun.getFullYear() === y))}>{y}</button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs font-semibold">
                        <button type="button" onClick={() => sec(bugun)} className="rounded px-2 py-1 text-primary transition-colors hover:bg-primary/5">Bugün</button>
                        {value && !required && <button type="button" onClick={() => sec(null)} className="rounded px-2 py-1 text-slate-600 transition-colors hover:bg-slate-100">Temizle</button>}
                    </div>
                </div>,
                document.body,
            )}
        </div></KapaliIpucu>
    );
}
