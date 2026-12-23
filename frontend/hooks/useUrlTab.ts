import { useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Açık sekmeyi adreste (?tab=) tutar: bağlantı doğrudan sekmeyi açar, yenilemede ve geri dönüşte sekme kaybolmaz.
 * Adreste tanınmayan bir değer varsa varsayılan sekme açılır.
 */
export default function useUrlTab<T extends string>(sekmeler: readonly T[], varsayilan: T): [T, (sekme: T) => void] {
    const parametreler = useSearchParams();
    const yol = usePathname();
    const istenen = parametreler.get('tab') as T | null;
    const etkin = istenen !== null && sekmeler.includes(istenen) ? istenen : varsayilan;

    const sec = useCallback((sekme: T) => {
        const yeni = new URLSearchParams(window.location.search);
        if (sekme === varsayilan) yeni.delete('tab'); else yeni.set('tab', sekme);
        const sorgu = yeni.toString();
        window.history.replaceState(null, '', sorgu ? `${yol}?${sorgu}` : yol);
    }, [yol, varsayilan]);

    return [etkin, sec];
}
