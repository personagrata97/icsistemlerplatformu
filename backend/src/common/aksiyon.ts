import { BadRequestException } from '@nestjs/common';

/** Aksiyon durumları. Birim bildirir, belgesini ekler; kaydı izleyen birim belgeyi kabul edince tamamlanır. Bulgu ve risk uyarısı aksiyonlarında ortaktır. */
export const AKSIYON = {
    ACIK: 'ACIK',
    /** Belge eklendi, karar bekleniyor */
    KANIT_INCELEMEDE: 'KANIT_BEKLENIYOR',
    TAMAMLANDI: 'TAMAMLANDI',
    /** Yapılmadan kapandı: kayıt başka yolla sonuçlandı ya da birim yeni plan bildirdi */
    KAPATILDI: 'KAPATILDI',
} as const;

export const AKSIYON_ADI: Record<string, string> = { ACIK: 'Açık', KANIT_BEKLENIYOR: 'Kanıt İncelemede', TAMAMLANDI: 'Tamamlandı', KAPATILDI: 'Yapılmadan Kapandı' };
export const AKSIYON_BITTI: string[] = [AKSIYON.TAMAMLANDI, AKSIYON.KAPATILDI];
/** "Vadesi yaklaşan" sayılan süre */
export const YAKLASAN_GUN = 15;

export const bitmemis = () => ({ durum: { notIn: AKSIYON_BITTI } });

/** Termin günü dolmadan gecikme sayılmaz. */
export function terminSiniri(ekGun = 0): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + ekGun);
    return d;
}

export const gecikmis = () => ({ ...bitmemis(), terminTarihi: { lt: terminSiniri() } });
export const yaklasan = () => ({ ...bitmemis(), terminTarihi: { gte: terminSiniri(), lt: terminSiniri(YAKLASAN_GUN + 1) } });

/** Aksiyon listesindeki durum süzgeci; GECIKMIS ve YAKLASAN termine göre seçer. */
export const durumKosullari = (durum?: string) =>
    (durum ?? '').split(',').filter(Boolean).map(d => (d === 'GECIKMIS' ? gecikmis() : d === 'YAKLASAN' ? yaklasan() : { durum: d }));

/** Bugünden önce olmayan termin tarihi (Türkiye saatine göre). */
export function gelecekTermin(deger: string): Date {
    const d = new Date(deger);
    if (d < new Date(new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10))) throw new BadRequestException('Geçmiş bir tarih seçilemez.');
    return d;
}

interface AksiyonAlanlari { aksiyonTanimi: string; terminTarihi: Date; sorumlu: string | null }
/** Düzeltilen aksiyonun yazılacak alanları; termin değişmediyse geçmiş bir gün olabilir. */
export function aksiyonDuzeltmesi(a: AksiyonAlanlari, { tanim, termin, sorumlu }: { tanim: string; termin: string; sorumlu?: string | null }): AksiyonAlanlari {
    const ayniGun = new Date(termin).toISOString().slice(0, 10) === a.terminTarihi.toISOString().slice(0, 10);
    const yeni = { aksiyonTanimi: tanim, terminTarihi: ayniGun ? a.terminTarihi : gelecekTermin(termin), sorumlu: sorumlu?.trim() || null };
    if (ayniGun && yeni.aksiyonTanimi === a.aksiyonTanimi && yeni.sorumlu === a.sorumlu) throw new BadRequestException('Aksiyonda değişiklik yapılmadı.');
    return yeni;
}

/** Aksiyon kararının kayıttaki karşılığı: hangi durumdan geçilebileceği, yazılacak alanlar ve işlem adı */
export function aksiyonKarari(durum: string) {
    const bitti = durum !== AKSIYON.ACIK;
    return {
        kosul: bitti ? { notIn: AKSIYON_BITTI } : { in: AKSIYON_BITTI }, data: { durum, tamamlanmaTarihi: bitti ? new Date() : null },
        ad: durum === AKSIYON.TAMAMLANDI ? 'Aksiyon tamamlandı' : bitti ? 'Aksiyon yapılmadan kapatıldı' : 'Aksiyon yeniden açıldı',
    };
}
