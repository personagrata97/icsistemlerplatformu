import { ChevronLeft, ChevronRight } from 'lucide-react';
import Tooltip from './Tooltip';

/** Yıl yıl gezilen ekranlarda kullanılır. Yıla tıklanınca içinde bulunulan yıla dönülür. */
export default function YilSecici({ yil, onChange, enAz = 2000, enCok = 2100 }: { yil: number; onChange: (yil: number) => void; enAz?: number; enCok?: number }) {
    const buYil = new Date().getFullYear();
    const dugme = 'flex h-full w-9 items-center justify-center text-slate-500 transition-colors hover:bg-slate-50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40';
    return (
        <div className="flex h-9 items-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <button type="button" aria-label="Önceki yıl" disabled={yil <= enAz} onClick={() => onChange(yil - 1)} className={dugme}><ChevronLeft size={18} /></button>
            <Tooltip content={yil === buYil ? '' : `${buYil} yılına dön`}>
                <button type="button" onClick={() => onChange(buYil)} className="h-full min-w-16 px-2 text-sm font-semibold tabular-nums text-slate-900">{yil}</button>
            </Tooltip>
            <button type="button" aria-label="Sonraki yıl" disabled={yil >= enCok} onClick={() => onChange(yil + 1)} className={dugme}><ChevronRight size={18} /></button>
        </div>
    );
}
