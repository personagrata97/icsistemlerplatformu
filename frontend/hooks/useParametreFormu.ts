import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParametreler, type ParametreDegisikligi, type Parametreler } from '@/lib/parametre-api';

const ayni = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Yürürlükteki değerlerin düzenlenen kopyası. `degisiklik` yalnızca farklı alanları taşır; fark yoksa null'dur. */
export default function useParametreFormu() {
    const yururlukteki = useParametreler();
    const [form, setForm] = useState<Parametreler | null>(yururlukteki);
    useEffect(() => { setForm(yururlukteki); }, [yururlukteki]);

    const degis = useCallback(<B extends keyof Parametreler>(bolum: B, alanlar: Partial<Parametreler[B]>) =>
        setForm(f => f && { ...f, [bolum]: { ...f[bolum], ...alanlar } }), []);

    const degisiklik = useMemo(() => {
        if (!form || !yururlukteki) return null;
        const fark: Record<string, Record<string, unknown>> = {};
        for (const bolum of ['identity', 'workflow', 'findingPolicy', 'samplingAndRisk'] as const) {
            if (!form[bolum] || !yururlukteki[bolum]) continue;
            const eski = yururlukteki[bolum] as unknown as Record<string, unknown>;
            const alanlar = Object.entries(form[bolum]).filter(([alan, deger]) => !ayni(deger, eski[alan]));
            if (alanlar.length) fark[bolum] = Object.fromEntries(alanlar);
        }
        return Object.keys(fark).length ? fark as ParametreDegisikligi : null;
    }, [form, yururlukteki]);

    // Kaydedilmemiş değişiklik varken sekme kapatılırsa tarayıcı sorar.
    useEffect(() => {
        if (!degisiklik) return;
        const sor = (e: BeforeUnloadEvent) => { e.preventDefault(); };
        window.addEventListener('beforeunload', sor);
        return () => window.removeEventListener('beforeunload', sor);
    }, [degisiklik]);

    return { form, degis, degisiklik, vazgec: () => setForm(yururlukteki) };
}
