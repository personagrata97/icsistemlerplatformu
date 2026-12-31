import { Prisma } from '@prisma/client';
import { BULGU } from './finding-workflow';

/** Birimin tebliğden sonra görebileceği bulgu durumları */
export const BIRIME_ACIK_DURUMLAR: string[] = [
    BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA,
    BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI,
];

export const birimeAcikMi = (bulgu: { status: string }): boolean => BIRIME_ACIK_DURUMLAR.includes(bulgu.status);
export const birimeAcikKosulu = (): Prisma.FindingWhereInput => ({ status: { in: BIRIME_ACIK_DURUMLAR } });
