import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { aramaBicimi, gunu, TARIHSIZ, type Alan, type ListeCubugu } from '@/lib/alanlar';
import { listeDurumu } from '@/lib/gezinti';
import { buildFilterOptions, type FilterOption } from '@/lib/filter-utils';

type Deger<T> = (kayit: T) => unknown;

export interface Suzgec<T> {
    deger: Deger<T>;
    /** Verilmezse seçenekler listedeki kayıtlardan çıkarılır */
    secenekler?: FilterOption[];
    /** Koddan ada: { RED: 'Limit Aşımı' } */
    adlar?: Record<string, string>;
    acilis?: string[];
    tek?: boolean;
}

interface Tanim<T, K extends Alan> {
    /** Aranan alanlar; arama kutusunun yazısı da buradan çıkar */
    ara?: Partial<Record<Alan, Deger<T>>>;
    suzgec?: Record<K, Suzgec<T>>;
    /** Başlangıç ve bitiş günüyle süzülen tarih */
    tarih?: { alan: Alan; deger: Deger<T> };
    yenile?: ListeCubugu['yenile'];
}

const degerleri = (ham: unknown) => (Array.isArray(ham) ? ham : [ham]).filter(d => d !== null && d !== undefined && d !== '').map(String);
const ayni = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** Kayıtları ekranda duran listenin araması ve süzgeçleri. Sunucuda sayfalanan listeler için useSunucuListesi kullanılır. */
export default function useListe<T, K extends Alan = never>(kayitlar: readonly T[], { ara = {}, suzgec: tanimlar = {} as Record<K, Suzgec<T>>, tarih, yenile }: Tanim<T, K>) {
    const alanlar = Object.keys(tanimlar) as K[];
    const anahtar = `${usePathname()}|${Object.keys(ara)}|${alanlar}`;
    const [onceki] = useState(() => listeDurumu.oku<{ arama: string; suzgec: Record<K, string[]>; aralik: typeof TARIHSIZ }>(anahtar));
    const [arama, setArama] = useState(onceki?.arama ?? '');
    const [suzgec, setSuzgec] = useState(() => onceki?.suzgec ?? Object.fromEntries(alanlar.map(a => [a, tanimlar[a].acilis ?? []])) as unknown as Record<K, string[]>);
    const [aralik, setAralik] = useState(onceki?.aralik ?? TARIHSIZ);
    useEffect(() => { listeDurumu.yaz(anahtar, { arama, suzgec, aralik }); }, [anahtar, arama, suzgec, aralik]);
    const tanim = useRef({ ara, tanimlar, tarih });
    tanim.current = { ara, tanimlar, tarih };

    const sec = (kayit: T, atlanan?: K) => (Object.keys(suzgec) as K[]).every(a => a === atlanan || !suzgec[a].length || degerleri(tanim.current.tanimlar[a].deger(kayit)).some(d => suzgec[a].includes(d)));
    const aranan = aramaBicimi(arama.trim());
    const { satirlar, bulunanlar } = useMemo(() => {
        const okunanlar = Object.values(tanim.current.ara) as Deger<T>[];
        const aralikta = (k: T) => {
            if (!aralik.bas && !aralik.son) return true;
            const ham = tanim.current.tarih?.deger(k);
            const gun = ham ? gunu(ham as string) : '';
            return !!gun && (!aralik.bas || gun >= aralik.bas) && (!aralik.son || gun <= aralik.son);
        };
        const bulunan = (aranan ? kayitlar.filter(k => okunanlar.some(o => degerleri(o(k)).some(d => aramaBicimi(d).includes(aranan)))) : [...kayitlar]).filter(aralikta);
        return { bulunanlar: bulunan, satirlar: bulunan.filter(k => sec(k)) };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kayitlar, aranan, suzgec, aralik]);

    const suz = (alan: K, secim: string[]) => setSuzgec(s => ({ ...s, [alan]: secim }));
    const temizle = () => { setArama(''); setAralik(TARIHSIZ); setSuzgec(Object.fromEntries(alanlar.map(a => [a, []])) as unknown as Record<K, string[]>); };
    const suzulu = !!aranan || !!aralik.bas || !!aralik.son || alanlar.some(a => suzgec[a].length > 0);
    const cubuk: ListeCubugu = {
        aranan: Object.keys(ara) as Alan[], arama, setArama, temizle, yenile,
        tarih: tarih && { alan: tarih.alan, ...aralik, sec: setAralik },
        suzgecler: alanlar.map(alan => {
            const t = tanimlar[alan];
            return { alan, secili: suzgec[alan], sec: (secim: string[]) => suz(alan, secim), tek: t.tek, secenekler: t.secenekler ?? buildFilterOptions(kayitlar as T[], k => degerleri(t.deger(k)), [], t.adlar) };
        }).filter(s => s.secenekler.length || !kayitlar.length), // seçeneği olmayan süzgeç gösterilmez
    };

    return {
        satirlar, arama, setArama, suzgec, suz, temizle, suzulu, cubuk,
        /** Üstteki sayı kartının sayısı: öteki süzgeçlere uyan kayıtlar içinde bu seçime girenler */
        say: (alan: K, secim: string[]) => bulunanlar.filter(k => sec(k, alan) && degerleri(tanimlar[alan].deger(k)).some(d => secim.includes(d))).length,
        /** Sayı kartı: tıklanınca listeyi süzer, yeniden tıklanınca süzgeci kaldırır */
        kart: (alan: K, secim: string[]) => ({ active: ayni(suzgec[alan], secim), onClick: () => suz(alan, ayni(suzgec[alan], secim) ? [] : secim) }),
        /** DataTable'a verilecek boş liste özellikleri */
        tablo: { searchTerm: arama, hasActiveFilters: suzulu, onClearFilters: temizle },
    };
}
