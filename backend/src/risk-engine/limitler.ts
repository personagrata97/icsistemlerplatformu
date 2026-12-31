export type Seviye = 'GREEN' | 'YELLOW' | 'RED';
export interface LimitSatiri { karsilastirma: string; esik_deger: unknown; seviye: string }

const ONEM: Record<string, number> = { YELLOW: 1, RED: 2 };
const ASILDI: Record<string, (deger: number, esik: number) => boolean> = {
    GT: (d, e) => d > e, GE: (d, e) => d >= e, LT: (d, e) => d < e, LE: (d, e) => d <= e,
};
export const altSinir = (l: { karsilastirma: string }) => l.karsilastirma.startsWith('L');
/** Aynı yöndeki iki eşikten hangisi daha ileride? Alt sınırlarda küçük, üst sınırlarda büyük olan. */
const ilerilik = (l: LimitSatiri) => (altSinir(l) ? -1 : 1) * Number(l.esik_deger);

/** Değerin aştığı limitlerin en ağırı; aynı seviyede birden çok eşik aşıldıysa en ileridekidir. */
export function asilanLimit<L extends LimitSatiri>(deger: number, limitler: L[]): L | null {
    return limitler.filter(l => ONEM[l.seviye] && ASILDI[l.karsilastirma]?.(deger, Number(l.esik_deger)))
        .sort((a, b) => ONEM[b.seviye] - ONEM[a.seviye] || ilerilik(b) - ilerilik(a))[0] ?? null;
}
/** Göstergenin risk seviyesi yalnızca limit tablosundan çıkar. */
export const seviyeBul = (deger: number, limitler: LimitSatiri[]): Seviye => (asilanLimit(deger, limitler)?.seviye as Seviye | undefined) ?? 'GREEN';

/** Aşım ağırlaştı mı? Seviye yükseldiyse ya da aynı seviyede bir sonraki eşik de aşıldıysa. */
export function dahaAgir(yeni: LimitSatiri, onceki: { seviye: string; esik_deger: unknown }): boolean {
    const fark = (ONEM[yeni.seviye] ?? 0) - (ONEM[onceki.seviye] ?? 0);
    return fark !== 0 ? fark > 0 : ilerilik(yeni) > ilerilik({ ...onceki, karsilastirma: yeni.karsilastirma });
}

/** Göstergenin değeri, birimiyle: %5,2 · 7.500.000 TL · 3 adet */
export function gostergeDegeri(deger: number, birim: string): string {
    const sayi = deger.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    return birim === 'YUZDE' ? `%${sayi}` : birim === 'TUTAR' ? `${sayi} TL` : birim === 'ADET' ? `${sayi} adet` : sayi;
}

/**
 * Limitlerin kendi içinde tutarlılığı: kritik eşik, erken uyarı eşiğinden sonra gelir.
 * Üst sınırlı göstergede kritik eşik daha büyük, alt sınırlı göstergede daha küçük olmalıdır.
 */
export function limitHatasi(limitler: LimitSatiri[], birim: string): string | null {
    if (birim === 'YUZDE' && limitler.some(l => Number(l.esik_deger) > 1000)) return 'Yüzde olarak izlenen göstergenin limiti %1.000’den büyük olamaz.';
    if (birim === 'ADET' && limitler.some(l => !Number.isInteger(Number(l.esik_deger)))) return 'Adet olarak izlenen göstergenin limitine tam sayı girin.';
    const kritikler = limitler.filter(l => l.seviye === 'RED');
    for (const uyari of limitler.filter(l => l.seviye === 'YELLOW')) {
        for (const kritik of kritikler) {
            if (ilerilik(kritik) <= ilerilik(uyari)) {
                return altSinir(kritik) ? 'Kritik limit, erken uyarı eşiğinin altında olmalı.' : 'Kritik limit, erken uyarı eşiğinin üstünde olmalı.';
            }
        }
    }
    return null;
}
