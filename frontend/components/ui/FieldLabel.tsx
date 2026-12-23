import clsx from 'clsx';

interface FieldLabelProps {
    label: string;
    required?: boolean;
    error?: boolean;
    htmlFor?: string;
    className?: string;
}

/** Form alanlarının ortak etiketi. Zorunlu alan yıldızı, `required` ile ya da etiketin sonundaki "*" ile gelsin aynı görünür. */
export default function FieldLabel({ label, required, error, htmlFor, className }: FieldLabelProps) {
    const ad = label.replace(/\s*\*\s*$/, '');
    return (
        <label
            htmlFor={htmlFor}
            title={ad}
            className={className || clsx('block text-xs font-semibold leading-5 min-h-[20px] mb-1.5', error ? 'text-rose-600' : 'text-slate-700')}
        >
            {ad}
            {(required || ad !== label) && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
    );
}
