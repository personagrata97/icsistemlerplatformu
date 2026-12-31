import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useToast } from '@/components/Toast';
import { TARIHSIZ, type Alan, type ListeCubugu, type TarihAraligi } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { FilterOption } from '@/lib/filter-utils';
import { listeDurumu } from '@/lib/gezinti';

export interface ListeIstegi { page: number; pageSize: number; ara: string; sortBy: string; sortDir: 'asc' | 'desc'; suzgec: Record<string, string[]>; tarih: TarihAraligi }

interface Ayar<K extends Alan> {
    /** Sunucunun aradığı alanlar; arama kutusunun yazısı da buradan çıkar */
    ara: readonly Alan[];
    sira: { sutun: string; yon: 'asc' | 'desc' };
    suzgec: Record<K, { secenekler: FilterOption[]; acilis?: string[] }>;
    /** Başlangıç ve bitiş günüyle süzülen tarih */
    tarih?: Alan;
    sayfaBoyu?: number;
    hata: string;
}

/** Sunucunun bir istekte verdiği en çok kayıt */
const EN_COK = 1000;
const ayni = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** Aranması, süzülmesi, sıralanması ve sayfalanması sunucuda yapılan liste. */
export default function useSunucuListesi<T, K extends Alan>(oku: (istek: ListeIstegi) => Promise<T>, { ara, sira: ilkSira, suzgec: tanimlar, tarih, sayfaBoyu = 20, hata }: Ayar<K>) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<T | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const anahtar = `${usePathname()}|${ara}|${Object.keys(tanimlar)}`;
    const [onceki] = useState(() => listeDurumu.oku<{ aranan: string; suzgec: Record<K, string[]>; aralik: TarihAraligi; sira: typeof ilkSira; sayfa: number }>(anahtar));
    const [arama, setArama] = useState(onceki?.aranan ?? '');
    const [aranan, setAranan] = useState(onceki?.aranan ?? '');
    const [suzgec, setSuzgec] = useState(() => onceki?.suzgec ?? Object.fromEntries((Object.keys(tanimlar) as K[]).map(k => [k, tanimlar[k].acilis ?? []])) as unknown as Record<K, string[]>);
    const [aralik, setAralik] = useState(onceki?.aralik ?? TARIHSIZ);
    const [sira, setSira] = useState(onceki?.sira ?? ilkSira);
    const [sayfa, setSayfa] = useState(onceki?.sayfa ?? 1);
    useEffect(() => { listeDurumu.yaz(anahtar, { aranan, suzgec, aralik, sira, sayfa }); }, [anahtar, aranan, suzgec, aralik, sira, sayfa]);
    const istekNo = useRef(0);
    const guncelOku = useRef(oku);
    guncelOku.current = oku;

    useEffect(() => {
        if (arama.trim() === aranan) return;
        const t = setTimeout(() => { setAranan(arama.trim()); setSayfa(1); }, 300);
        return () => clearTimeout(t);
    }, [arama, aranan]);

    const yenile = useCallback(async () => {
        const no = ++istekNo.current;
        setYukleniyor(true);
        try {
            const sonuc = await guncelOku.current({ page: sayfa, pageSize: sayfaBoyu, ara: aranan, sortBy: sira.sutun, sortDir: sira.yon, suzgec, tarih: aralik });
            if (no !== istekNo.current) return;
            // Son sayfadaki kayıtlar silindiyse ya da süzgeç dışında kaldıysa boş sayfada kalınmaz.
            const { items, total } = sonuc as { items?: unknown[]; total?: number };
            if (sayfa > 1 && items?.length === 0 && total) setSayfa(Math.max(1, Math.ceil(total / sayfaBoyu)));
            setVeri(sonuc);
        } catch (e) {
            if (no === istekNo.current) showToast(getUserErrorMessage(e, hata), 'error');
        } finally {
            if (no === istekNo.current) setYukleniyor(false);
        }
    }, [sayfa, sayfaBoyu, aranan, sira, suzgec, aralik, hata, showToast]);
    useEffect(() => { yenile(); }, [yenile]);

    const suz = (alan: K, secim: string[]) => { setSuzgec(s => ({ ...s, [alan]: secim })); setSayfa(1); };
    const temizle = () => {
        setArama('');
        setAranan('');
        setAralik(TARIHSIZ);
        setSuzgec(s => Object.fromEntries(Object.keys(s).map(k => [k, []])) as unknown as Record<K, string[]>);
        setSayfa(1);
    };
    // Açılışta gelen süzgeç kullanıcının seçimi sayılmaz; liste boşsa "arama sonucu yok" denmez.
    const [acilis] = useState(suzgec);
    const suzulu = aranan !== '' || !!aralik.bas || !!aralik.son || (Object.keys(suzgec) as K[]).some(k => suzgec[k].length > 0 && !ayni(suzgec[k], acilis[k] ?? []));

    const tarihSec = (yeni: TarihAraligi) => { setAralik(yeni); setSayfa(1); };
    const cubuk: ListeCubugu = { aranan: ara, tarih: tarih && { alan: tarih, ...aralik, sec: tarihSec }, arama, setArama, temizle, yenile, suzgecler: (Object.keys(tanimlar) as K[]).map(alan => ({ alan, secenekler: tanimlar[alan].secenekler, secili: suzgec[alan], sec: secim => suz(alan, secim) })) };

    return {
        cubuk, veri, yenile, arama, setArama, suzgec, suz, temizle, suzulu,
        /** Ekrandaki arama, süzgeç ve sıralamayla bütün kayıtlar; dışa aktarma bunu kullanır */
        tumunuOku: async () => {
            const sayfaOku = (page: number) => oku({ page, pageSize: EN_COK, ara: aranan, sortBy: sira.sutun, sortDir: sira.yon, suzgec, tarih: aralik });
            const ilk = await sayfaOku(1), { items, total = 0 } = ilk as { items?: unknown[]; total?: number };
            if (!items || total <= items.length) return ilk;
            for (let p = 2; items.length < total; p++) {
                const { items: yeni = [] } = await sayfaOku(p) as { items?: unknown[] };
                if (!yeni.length) break;
                items.push(...yeni);
            }
            return ilk;
        },
        sorgu: { ara: aranan, sortBy: sira.sutun, sortDir: sira.yon, suzgec, tarih: aralik }, tarihSec,
        /** Üstteki sayı kartı: tıklanınca listeyi süzer, yeniden tıklanınca süzgeci kaldırır */
        kart: (alan: K, secim: string[]) => ({ active: ayni(suzgec[alan], secim), onClick: () => suz(alan, ayni(suzgec[alan], secim) ? [] : secim) }),
        /** DataTable'a verilecek sıralama, sayfalama ve boş liste özellikleri */
        tablo: {
            loading: yukleniyor && !veri,
            sortColumn: sira.sutun,
            sortDirection: sira.yon,
            onSort: (sutun: string, yon?: 'asc' | 'desc') => { setSira(s => ({ sutun, yon: yon ?? (s.sutun === sutun && s.yon === 'asc' ? 'desc' : 'asc') })); setSayfa(1); },
            searchTerm: aranan,
            hasActiveFilters: suzulu,
            onClearFilters: temizle,
            paginated: true, manualPagination: true, currentPage: sayfa, onPageChange: setSayfa, itemsPerPage: sayfaBoyu,
        } as const,
    };
}
