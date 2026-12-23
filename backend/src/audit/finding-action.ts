import { Prisma } from '@prisma/client';

/** Bulgu aksiyonu durumları. Birim bildirir, belgesini ekler; teftiş belgeyi kabul edince tamamlanır. */
export const AKSIYON = {
    ACIK: 'ACIK',
    /** Birim belge ekledi, karar bekleniyor */
    KANIT_INCELEMEDE: 'KANIT_BEKLENIYOR',
    TAMAMLANDI: 'TAMAMLANDI',
    /** Yapılmadan kapandı: bulgu risk kabulüyle sonuçlandı ya da birim yeni plan bildirdi */
    KAPATILDI: 'KAPATILDI',
} as const;

export const AKSIYON_BITTI: string[] = [AKSIYON.TAMAMLANDI, AKSIYON.KAPATILDI];
/** Ana panelde "vadesi yaklaşan" sayılan süre */
export const YAKLASAN_GUN = 15;

export const bitmemis = (): Prisma.FindingActionWhereInput => ({ durum: { notIn: AKSIYON_BITTI } });

/** Termin günü dolmadan gecikme sayılmaz. */
export function terminSiniri(ekGun = 0): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + ekGun);
    return d;
}

export const gecikmis = (): Prisma.FindingActionWhereInput => ({ ...bitmemis(), terminTarihi: { lt: terminSiniri() } });
export const yaklasan = (): Prisma.FindingActionWhereInput => ({ ...bitmemis(), terminTarihi: { gte: terminSiniri(), lt: terminSiniri(YAKLASAN_GUN + 1) } });

export interface BildirilenAksiyon { tanim: string; termin: Date; sorumlu?: string | null }

/** Birimin yanıtındaki aksiyon planını yazar; önceki yanıttan kalan ve üzerinde işlem yapılmamış aksiyonların yerini alır. */
export async function aksiyonPlaniYaz(tx: Prisma.TransactionClient, findingId: string, aksiyonlar: BildirilenAksiyon[], olusturanId: string) {
    const eskiler = await tx.findingAction.findMany({ where: { findingId, durum: AKSIYON.ACIK }, select: { id: true } });
    const belgeliler = (await tx.evidence.findMany({
        where: { kaynakTuru: 'AKSIYON', kaynakId: { in: eskiler.map(a => a.id) } }, select: { kaynakId: true },
    })).map(k => k.kaynakId);
    if (belgeliler.length) await tx.findingAction.updateMany({ where: { id: { in: belgeliler } }, data: { durum: AKSIYON.KAPATILDI, tamamlanmaTarihi: new Date() } });
    await tx.findingAction.deleteMany({ where: { id: { in: eskiler.map(a => a.id).filter(id => !belgeliler.includes(id)) } } });
    await tx.findingAction.createMany({
        data: aksiyonlar.map(a => ({ findingId, aksiyonTanimi: a.tanim, terminTarihi: a.termin, sorumlu: a.sorumlu?.trim() || null, olusturanId })),
    });
}
