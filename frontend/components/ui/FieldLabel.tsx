import clsx from 'clsx';
import { Info } from 'lucide-react';
import Tooltip from './Tooltip';

interface FieldLabelProps {
    label: string;
    required?: boolean;
    error?: boolean;
    htmlFor?: string;
    className?: string;
    tooltip?: string;
}

/** Form alanlarının ortak etiketi. Zorunlu alan yıldızı, `required` ile ya da etiketin sonundaki "*" ile gelsin aynı görünür. */
export default function FieldLabel({ label, required, error, htmlFor, className, tooltip }: FieldLabelProps) {
    const ad = label.replace(/\s*\*\s*$/, '');
    return (
        <label
            htmlFor={htmlFor}
            className={className || clsx('block text-xs font-semibold leading-5 min-h-[20px] mb-1.5', error ? 'text-red-600' : 'text-slate-700')}
        >
            {ad}
            {(required || ad !== label) && <span className="text-red-500 ml-0.5">*</span>}
            {tooltip && <Tooltip content={tooltip}><Info size={13} className="ml-1 inline cursor-help text-slate-400" /></Tooltip>}
        </label>
    );
}
