import type { PrismaService } from '../common/prisma.service';
import { EGITIM, harcanan, planlanan, UCRETLI_EGITIM } from './egitim';
import { type EkipModulu, ekipUyesi } from './ekip.service';

/** Ekibin bir dönemde biten eğitimleri. Ekipten ayrılanların eğitimleri de vardır, ekip eğitimi tek satırdır. */
export async function donemEgitimleri(prisma: PrismaService, modul: EkipModulu, bas: Date, son: Date) {
    const nerede = { status: { in: UCRETLI_EGITIM }, endDate: { gte: bas, lte: son } }, alanlar = { id: true, name: true, provider: true, startDate: true, endDate: true, hours: true, status: true, tahminiUcret: true, ucret: true } as const;
    const [kisisel, toplu] = await Promise.all([
        prisma.userTraining.findMany({ where: { ...nerede, batchId: null, isDeleted: false, user: ekipUyesi(modul) }, orderBy: { endDate: 'asc' }, select: { ...alanlar, userId: true } }),
        prisma.trainingBatch.findMany({ where: { ...nerede, modul }, orderBy: { endDate: 'asc' }, select: { ...alanlar, trainings: { where: { isDeleted: false }, select: { userId: true, status: true } } } }),
    ]);
    return [
        ...kisisel.map(({ userId, ...e }) => ({ ...e, katilimcilar: [{ userId, status: e.status }] })),
        ...toplu.map(({ trainings, ...e }) => ({ ...e, katilimcilar: trainings })),
    ].map(e => ({ ...e, harcanan: harcanan(e), planlanan: planlanan(e), katilan: e.katilimcilar.filter(k => k.status === EGITIM.TAMAM).length }));
}
export type DonemEgitimi = Awaited<ReturnType<typeof donemEgitimleri>>[number];

export const yilinEgitimleri = (prisma: PrismaService, modul: EkipModulu, yil: number) => donemEgitimleri(prisma, modul, new Date(Date.UTC(yil, 0, 1)), new Date(Date.UTC(yil + 1, 0, 1) - 1));
/** Ekip eğitiminin ücreti katılımcılara eşit bölünür. */
export const kisininUcreti = (l: DonemEgitimi[], userId: string, alan: 'harcanan' | 'planlanan' = 'harcanan') => l.reduce((t, e) => t + (e.katilimcilar.some(k => k.userId === userId) ? e[alan] / e.katilimcilar.length : 0), 0);
export const ucretToplami = (l: DonemEgitimi[], alan: 'harcanan' | 'planlanan') => l.reduce((t, e) => t + e[alan], 0);
