import { Prisma } from '@prisma/client';
import { BULGU } from './finding-workflow';

/** Birimin tebliğden sonra görebileceği bulgu durumları */
export const BIRIME_ACIK_DURUMLAR: string[] = [
    BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA,
    BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI,
];

/** Bu durum tebliğden önce de kullanılır; birim yalnızca tebliğ edilmiş olanları görür. */
const TEBLIG_SARTLI_DURUMLAR: string[] = [BULGU.REVIZYON];

export function birimeAcikMi(bulgu: { status: string; notificationDate: Date | null }): boolean {
    return BIRIME_ACIK_DURUMLAR.includes(bulgu.status) || (TEBLIG_SARTLI_DURUMLAR.includes(bulgu.status) && bulgu.notificationDate !== null);
}

export function birimeAcikKosulu(): Prisma.FindingWhereInput {
    return { OR: [{ status: { in: BIRIME_ACIK_DURUMLAR } }, { status: { in: TEBLIG_SARTLI_DURUMLAR }, notificationDate: { not: null } }] };
}
