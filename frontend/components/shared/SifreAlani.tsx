import FormInput from '@/components/ui/FormInput';

/** Belge imzalarken istenen şifre. İmza atılan bütün pencerelerde aynıdır. */
export default function SifreAlani({ value, onChange }: { value: string; onChange: (sifre: string) => void }) {
    return <FormInput label="Şifreniz" type="password" autoComplete="current-password" required value={value} onChange={e => onChange(e.target.value)} helperText="Sisteme girerken kullandığınız şifre" />;
}
