import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface ListeIstegi { page: number; pageSize: number; ara: string; sortBy: string; sortDir: 'asc' | 'desc'; suzgec: Record<string, string[]> }

interface Ayar<K extends string> {
    sira: { sutun: string; yon: 'asc' | 'desc' };
    /** Süzgeçlerin açılıştaki değerleri */
    suzgec: Record<K, string[]>;
    sayfaBoyu?: number;
    hata: string;
}

const ayni = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** Aranması, süzülmesi, sıralanması ve sayfalanması sunucuda yapılan liste. */
export default function useSunucuListesi<T, K extends string = string>(oku: (istek: ListeIstegi) => Promise<T>, { sira: ilkSira, suzgec: ilkSuzgec, sayfaBoyu = 20, hata }: Ayar<K>) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<T | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [aranan, setAranan] = useState('');
    const [suzgec, setSuzgec] = useState<Record<K, string[]>>(ilkSuzgec);
    const [sira, setSira] = useState(ilkSira);
    const [sayfa, setSayfa] = useState(1);
    const istekNo = useRef(0);
    const guncelOku = useRef(oku);
    guncelOku.current = oku;

    useEffect(() => {
        const t = setTimeout(() => { setAranan(arama.trim()); setSayfa(1); }, 300);
        return () => clearTimeout(t);
    }, [arama]);

    const yenile = useCallback(async () => {
        const no = ++istekNo.current;
        setYukleniyor(true);
        try {
            const sonuc = await guncelOku.current({ page: sayfa, pageSize: sayfaBoyu, ara: aranan, sortBy: sira.sutun, sortDir: sira.yon, suzgec });
            if (no === istekNo.current) setVeri(sonuc);
        } catch (e) {
            if (no === istekNo.current) showToast(getUserErrorMessage(e, hata), 'error');
        } finally {
            if (no === istekNo.current) setYukleniyor(false);
        }
    }, [sayfa, sayfaBoyu, aranan, sira, suzgec, hata, showToast]);
    useEffect(() => { yenile(); }, [yenile]);

    const suz = (alan: K, secim: string[]) => { setSuzgec(s => ({ ...s, [alan]: secim })); setSayfa(1); };
    const temizle = () => {
        setArama('');
        setAranan('');
        setSuzgec(s => Object.fromEntries(Object.keys(s).map(k => [k, []])) as unknown as Record<K, string[]>);
        setSayfa(1);
    };
    // Açılışta gelen süzgeç kullanıcının seçimi sayılmaz; liste boşsa "arama sonucu yok" denmez.
    const [acilis] = useState(ilkSuzgec);
    const suzulu = aranan !== '' || (Object.keys(suzgec) as K[]).some(k => suzgec[k].length > 0 && !ayni(suzgec[k], acilis[k] ?? []));

    return {
        veri, yenile, arama, setArama, suzgec, suz, temizle, suzulu,
        /** Üstteki sayı kartı: tıklanınca listeyi süzer, yeniden tıklanınca süzgeci kaldırır */
        kart: (alan: K, secim: string[]) => ({ active: ayni(suzgec[alan], secim), onClick: () => suz(alan, ayni(suzgec[alan], secim) ? [] : secim) }),
        /** DataTable'a verilecek sıralama, sayfalama ve boş liste özellikleri */
        tablo: {
            loading: yukleniyor && !veri,
            sortColumn: sira.sutun,
            sortDirection: sira.yon,
            onSort: (sutun: string) => { setSira(s => ({ sutun, yon: s.sutun === sutun && s.yon === 'asc' ? 'desc' : 'asc' })); setSayfa(1); },
            hasActiveFilters: suzulu,
            onClearFilters: temizle,
            paginated: true, manualPagination: true, currentPage: sayfa, onPageChange: setSayfa, itemsPerPage: sayfaBoyu,
        } as const,
    };
}
