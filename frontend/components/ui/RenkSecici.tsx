import FieldLabel from './FieldLabel';
import FormInput from './FormInput';

/** Renk kutusu ve yanında kodu; ikisi birlikte değişir. */
export default function RenkSecici({ label, value, onChange, error, helperText }: { label: string; value: string; onChange: (renk: string) => void; error?: string; helperText?: string }) {
    const gecerli = /^#[0-9a-f]{6}$/i.test(value);
    return (
        <div>
            <FieldLabel label={label} required />
            <div className="flex items-start gap-2">
                <input
                    type="color" aria-label={`${label}, paletten seç`} value={gecerli ? value : '#000000'} onChange={e => onChange(e.target.value)}
                    className="h-[42px] w-14 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1.5"
                />
                <FormInput aria-label={`${label} kodu`} maxLength={7} placeholder="#1a4f8b" value={value} error={error} helperText={helperText} onChange={e => onChange(e.target.value.trim().toLowerCase())} />
            </div>
        </div>
    );
}
