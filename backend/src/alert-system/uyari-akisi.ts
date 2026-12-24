import { AkisIslemi, akisKur } from '../common/akis';

/** frontend/lib/risk-uyari.ts ile aynı tutulur. */
export const UYARI = {
    ACIK: 'OPEN',
    ATANDI: 'ASSIGNED',
    YANITLANDI: 'RESPONSE_SUBMITTED',
    AKSIYONDA: 'IN_ACTION',
    KAPANDI: 'CLOSED',
    ARSIV: 'ARCHIVED',
} as const;
export const UYARI_ADI: Record<string, string> = {
    OPEN: 'Yeni', ASSIGNED: 'Birim Yanıtı Bekleniyor', RESPONSE_SUBMITTED: 'Birim Yanıtladı', IN_ACTION: 'Aksiyon Sürüyor', CLOSED: 'Kapandı', ARCHIVED: 'Arşivlendi',
};
export const UYARI_BITTI: string[] = [UYARI.KAPANDI, UYARI.ARSIV];

export type UyariIslemi = 'BIRIME_ATA' | 'YANITI_IADE_ET' | 'AKSIYON_EKLE' | 'KAPAT';
export interface UyariBaglami {
    durum: string;
    bitmemisAksiyon: number;
    tamamlananAksiyon: number;
    /** Gösterge son hesaplamada limitin içine döndü */
    normaleDondu: boolean;
}

/**
 * Uyarı akışı: Yeni → Birim Yanıtı Bekleniyor → Birim Yanıtladı → Aksiyon Sürüyor → Kapandı.
 * Uyarı, birimin aksiyonu belgesiyle tamamlanınca ya da gösterge limitin içine dönünce kapatılabilir.
 */
export const UYARI_ISLEMLERI: Record<UyariIslemi, AkisIslemi<UyariBaglami, null, 'ATA' | 'AKSIYON'>> = {
    BIRIME_ATA: {
        ad: 'Birime Ata', kayit: 'Uyarı birime atandı', kaynak: [UYARI.ACIK, UYARI.ATANDI], yetki: ['RISK:EDIT'], gorunum: 'ikincil', pencere: 'ATA',
    },
    YANITI_IADE_ET: {
        ad: 'Yanıtı İade Et', kayit: 'Birim yanıtı iade edildi', kaynak: [UYARI.YANITLANDI], yetki: ['RISK:EDIT'], gorunum: 'ikincil',
        not: { etiket: 'İade gerekçesi', zorunlu: true, enAz: 10 },
    },
    AKSIYON_EKLE: {
        ad: 'Aksiyon Ekle', kayit: 'Uyarıya aksiyon eklendi', kaynak: [UYARI.YANITLANDI, UYARI.AKSIYONDA], yetki: ['RISK:EDIT'], gorunum: 'ikincil', pencere: 'AKSIYON',
    },
    KAPAT: {
        ad: 'Kapat', kayit: 'Uyarı kapatıldı', kaynak: [UYARI.ACIK, UYARI.ATANDI, UYARI.YANITLANDI, UYARI.AKSIYONDA], yetki: ['RISK:ALERT_CLOSE'], gorunum: 'birincil',
        not: { etiket: 'Kapatma gerekçesi', zorunlu: true, enAz: 10 },
        engel: b => {
            if (b.bitmemisAksiyon) return `Kapatmak için ${b.bitmemisAksiyon} aksiyonun daha tamamlanması gerekir.`;
            return b.tamamlananAksiyon || b.normaleDondu ? null : 'Uyarı, birimin aksiyonu tamamlanınca ya da gösterge limitin içine dönünce kapatılabilir.';
        },
    },
};

export const uyariAkisi = akisKur(UYARI_ISLEMLERI);

const ONEM: Record<string, number> = { YELLOW: 1, RED: 2 };
const ASILDI: Record<string, (deger: number, esik: number) => boolean> = {
    GT: (d, e) => d > e, GE: (d, e) => d >= e, LT: (d, e) => d < e, LE: (d, e) => d <= e, EQ: (d, e) => Math.abs(d - e) < 0.0001,
};

/** Değerin aştığı limitlerin en ağırı. GREEN satırları hedef aralığıdır, uyarı doğurmaz. */
export function asilanLimit<L extends { karsilastirma: string; esik_deger: unknown; seviye: string }>(deger: number, limitler: L[]): L | null {
    return limitler.filter(l => ONEM[l.seviye] && ASILDI[l.karsilastirma]?.(deger, Number(l.esik_deger)))
        .sort((a, b) => ONEM[b.seviye] - ONEM[a.seviye])[0] ?? null;
}
export const dahaAgir = (yeni: string, eski: string) => (ONEM[yeni] ?? 0) > (ONEM[eski] ?? 0);

/** Göstergenin değeri, birimiyle: %5,2 · ₺7.500.000 · 3 adet */
export function gostergeDegeri(deger: number, birim: string): string {
    const sayi = deger.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    return birim === 'YUZDE' ? `%${sayi}` : birim === 'TUTAR' ? `₺${sayi}` : birim === 'ADET' ? `${sayi} adet` : sayi;
}
