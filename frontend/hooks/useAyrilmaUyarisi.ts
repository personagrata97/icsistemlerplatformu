import { useEffect } from 'react';

/** Kaydedilmemiş değişiklik varken sekme kapatılırsa tarayıcı sorar. */
export default function useAyrilmaUyarisi(degisti: boolean) {
    useEffect(() => {
        if (!degisti) return;
        const sor = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', sor);
        return () => window.removeEventListener('beforeunload', sor);
    }, [degisti]);
}
