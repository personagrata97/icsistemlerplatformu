'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, LucideIcon, X, XCircle } from 'lucide-react';
import { ANLAM, type Anlam } from '@/lib/anlam';

type ToastType = 'success' | 'error' | 'warning' | 'info';
interface Bildiri { id: number; metin: string; tur: ToastType }

/** Okunma süresi metnin önemine göredir; hata, kullanıcı ne olduğunu okuyabilsin diye en uzun kalır. */
const TURLER: Record<ToastType, { anlam: Anlam; simge: LucideIcon; ad: string; sure: number }> = {
    success: { anlam: 'success', simge: CheckCircle2, ad: 'Tamamlandı', sure: 4000 },
    info: { anlam: 'info', simge: Info, ad: 'Bilgi', sure: 5000 },
    warning: { anlam: 'warning', simge: AlertTriangle, ad: 'Uyarı', sure: 7000 },
    error: { anlam: 'danger', simge: XCircle, ad: 'Hata', sure: 10000 },
};
const EN_COK = 4;

const ToastContext = createContext<{ showToast: (metin: string, tur?: ToastType) => void } | undefined>(undefined);

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) throw new Error('useToast must be used within a ToastProvider');
    return context;
}

/** İletinin sonunda nokta yoksa eklenir; her ekranda aynı biçimde okunur. */
const cumle = (metin: string) => { const m = String(metin ?? '').trim(); return /[.!?…:]$/.test(m) ? m : `${m}.`; };

function Kart({ metin, tur, kapat }: Omit<Bildiri, 'id'> & { kapat: () => void }) {
    const { anlam, simge: Simge, ad, sure } = TURLER[tur];
    const [bekle, setBekle] = useState(false);
    const kapanis = useRef(kapat);
    kapanis.current = kapat;
    useEffect(() => {
        if (bekle) return;
        const t = setTimeout(() => kapanis.current(), sure);
        return () => clearTimeout(t);
    }, [bekle, sure]);

    return (
        <div
            role={tur === 'error' || tur === 'warning' ? 'alert' : 'status'}
            onMouseEnter={() => setBekle(true)} onMouseLeave={() => setBekle(false)} onFocus={() => setBekle(true)} onBlur={() => setBekle(false)}
            className="toast-kart pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
        >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ANLAM[anlam].simge}`}><Simge size={18} aria-hidden /></span>
            <p className="min-w-0 flex-1 self-center break-words text-sm font-medium leading-snug text-slate-800 [overflow-wrap:anywhere]"><span className="sr-only">{ad}: </span>{metin}</p>
            <button type="button" aria-label="Kapat" onClick={kapat} className="shrink-0 self-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"><X size={16} /></button>
        </div>
    );
}

/** İşlem sonuçlarının kısa iletileri. Üstte ortada açılır: başlığı, düğmeleri ve pencerelerin alt çubuğunu kapatmaz. */
export function ToastProvider({ children }: { children: ReactNode }) {
    const [bildiriler, setBildiriler] = useState<Bildiri[]>([]);
    const sira = useRef(0);

    const showToast = useCallback((ham: string, tur: ToastType = 'success') => {
        const metin = cumle(ham);
        const id = ++sira.current;
        // Aynı ileti ekrandayken ikincisi açılmaz, süresi yeniden başlar.
        setBildiriler(b => [...b.filter(x => x.metin !== metin || x.tur !== tur), { id, metin, tur }].slice(-EN_COK));
    }, []);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div className="pointer-events-none fixed left-1/2 top-3 z-[100001] flex w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 lg:ml-16 flex-col gap-2">
                {bildiriler.map(({ id, metin, tur }) => <Kart key={id} metin={metin} tur={tur} kapat={() => setBildiriler(b => b.filter(x => x.id !== id))} />)}
            </div>
        </ToastContext.Provider>
    );
}
