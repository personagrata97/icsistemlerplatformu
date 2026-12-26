import { createHash } from 'crypto';
import { belgeKur, kurumBicimi, type BelgeAyari, type Imzaci, type Kolon, type Renk, type Tablo } from './belge';
import { wordKur, type BelgeYazici } from './word';

/** Belgenin yazılmış hali: hangi bölüm hangi içerikle. Sonradan kayıtlar değişse de aynı belge yeniden üretilir. */
export interface BelgeKaydi { ayar: BelgeAyari; bolumler: [string, unknown[]][] }

const BOLUMLER = ['belgeBasligi', 'baslik', 'altBaslik', 'paragraf', 'alanlar', 'bulgu', 'maddeler', 'bilgi', 'sayilar', 'dagilim', 'kutu', 'tablo'] as const;

/** Etiket rengini veren kural metne çevrilemez; tablodaki her değerin rengi yazılır. */
const tabloyuYaz = ({ kolonlar, ...t }: Tablo) => ({
    ...t, kolonlar: kolonlar.map((k, i) => (typeof k === 'string' || !k.etiket ? k : {
        ...k, etiket: Object.fromEntries(t.satirlar.map(s => String((Array.isArray(s[i]) ? s[i][0] : s[i]) ?? '')).map(d => [d, k.etiket!(d)])),
    })),
});
const tabloyuOku = ({ kolonlar, ...t }: ReturnType<typeof tabloyuYaz>): Tablo => ({
    ...t, kolonlar: kolonlar.map(k => (typeof k === 'string' || !k.etiket ? k as string | Kolon : { ...k, etiket: (d: string): Renk => (k.etiket as Record<string, Renk>)[d] ?? 'gri' })),
});

/** Belgeyi çizmek yerine kaydeder; servisler belgeyi aynı kodla yazar. İmza kayda girmez, belge çizilirken eklenir. */
export function belgeKaydet(ayar: BelgeAyari): { yazici: BelgeYazici; metin: () => string } {
    const kayit: BelgeKaydi = { ayar: { ...ayar, bicim: ayar.bicim ?? kurumBicimi() }, bolumler: [] };
    const yazici = Object.fromEntries(BOLUMLER.map(ad => [ad, (...girdi: unknown[]) => { kayit.bolumler.push([ad, ad === 'tablo' ? [tabloyuYaz(girdi[0] as Tablo)] : girdi]); }]));
    return { yazici: { ...yazici, imza: () => undefined, bitir: async () => Buffer.alloc(0) } as unknown as BelgeYazici, metin: () => JSON.stringify(kayit) };
}

/** İmzalardan sonra olanlar (kabulün sona ermesi gibi) imzalanan metne karışmasın diye imzaların altına yazılır. */
export function belgeCiz(metin: string, dosya: 'pdf' | 'docx', imzacilar: Imzaci[], sonrasi?: (b: BelgeYazici) => void): Promise<Buffer> {
    const { ayar, bolumler } = JSON.parse(metin) as BelgeKaydi;
    const b: BelgeYazici = dosya === 'docx' ? wordKur(ayar) : belgeKur(ayar);
    for (const [ad, girdi] of bolumler) if ((BOLUMLER as readonly string[]).includes(ad)) (b as any)[ad](...(ad === 'tablo' ? [tabloyuOku(girdi[0] as never)] : girdi));
    b.imza(imzacilar);
    sonrasi?.(b);
    return b.bitir();
}

export const icerikOzeti = (metin: string) => createHash('sha256').update(metin).digest('hex');
/** Belgede ayrıntısı yazılan bulgular */
export const belgedekiBulgular = (metin: string): string[] => (JSON.parse(metin) as BelgeKaydi).bolumler.filter(([ad]) => ad === 'bulgu').map(([, g]) => (g[0] as { anahtar?: string }).anahtar).filter((x): x is string => !!x);
