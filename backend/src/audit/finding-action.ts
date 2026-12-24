import { Prisma } from '@prisma/client';
import { AKSIYON } from '../common/aksiyon';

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
