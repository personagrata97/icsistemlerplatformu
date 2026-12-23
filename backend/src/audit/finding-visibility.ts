import { Prisma } from '@prisma/client';

/** Birimin tebliğden sonra görebileceği bulgu durumları */
export const BIRIME_ACIK_DURUMLAR = [
    'Tebliğ Edildi', 'Birim Yanıtladı', 'Takip Ediliyor', 'Doğrulama Bekliyor', 'Devam Ediyor', 'Tamamlandı',
    'Tarihi Geçmiş', 'Süresi Geçti', 'Kapatıldı', 'Kapalı', 'Risk Kabul Edildi', 'Denetim Esnasında Giderildi',
];

/** Bu durumlar tebliğden önce de kullanılır; birim yalnızca tebliğ edilmiş olanları görür. */
const TEBLIG_SARTLI_DURUMLAR = ['Revizyon Gerekli', 'Açık'];

export function birimeAcikMi(bulgu: { status: string; notificationDate: Date | null }): boolean {
    return BIRIME_ACIK_DURUMLAR.includes(bulgu.status) || (TEBLIG_SARTLI_DURUMLAR.includes(bulgu.status) && bulgu.notificationDate !== null);
}

export function birimeAcikKosulu(): Prisma.FindingWhereInput {
    return { OR: [{ status: { in: BIRIME_ACIK_DURUMLAR } }, { status: { in: TEBLIG_SARTLI_DURUMLAR }, notificationDate: { not: null } }] };
}
