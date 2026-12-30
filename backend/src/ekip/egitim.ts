import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { tl } from '../common/tutar';
import type { EgitimDto } from './ozluk.dto';

/** Eğitim kaydının durumları. Yıllık hedefe yalnızca tamamlanan eğitim sayılır. frontend/lib/egitim-api.ts ile aynı tutulur. */
export const EGITIM = {
    ONAYDA: 'Onay Bekliyor', PLANLANDI: 'Planlandı', KATILIM: 'Katılım Onayında', TAMAM: 'Tamamlandı', KATILMADI: 'Katılmadı', RET: 'Reddedildi', IPTAL: 'İptal Edildi',
} as const;
/** Bitmiş ama katılımı henüz girilmemiş eğitimin ekranda görünen durumu */
export const KATILIM_BEKLIYOR = 'Katılım Bekliyor';
/** Yöneticinin karar vereceği kayıtlar */
export const KARAR_BEKLEYEN_EGITIM: string[] = [EGITIM.ONAYDA, EGITIM.KATILIM];
/** Kişinin takvimini dolduran eğitimler */
export const TAKVIMDEKI_EGITIM: string[] = [EGITIM.PLANLANDI, EGITIM.KATILIM, EGITIM.TAMAM];
/** Kişinin kendi silebildiği kayıtlar. Tamamlanan ya da katılmadığı eğitimi yönetici siler. */
export const KENDI_SILEBILIR: string[] = [EGITIM.ONAYDA, EGITIM.PLANLANDI, EGITIM.KATILIM, EGITIM.RET];

export const EGITIM_KANITI = 'EGITIM', SERTIFIKA_KANITI = 'SERTIFIKA';
const GUN = 86400000;
/** Bir günde sayılabilecek en çok eğitim saati */
const GUNLUK_SAAT = 12;

export const gunSonu = (t = new Date()) => new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(t) + 'T23:59:59.999Z');
/** Son günü gelen eğitim bitmiş sayılır. */
export const egitimBitti = (e: { endDate: Date }) => e.endDate <= gunSonu();

export const gorunenDurum = (e: { status: string; endDate: Date }) => (e.status === EGITIM.PLANLANDI && egitimBitti(e) ? KATILIM_BEKLIYOR : e.status);

/** Eğitimin tarih ve süre kuralları, kişisel kayıtta da toplu atamada da geçerlidir. */
export function egitimBilgisi(dto: Pick<EgitimDto, 'name' | 'provider' | 'startDate' | 'endDate' | 'hours'>) {
    const [startDate, endDate] = [new Date(dto.startDate), new Date(dto.endDate)];
    if (endDate < startDate) throw new BadRequestException('Bitiş tarihi başlangıçtan önce olamaz.');
    const gun = Math.round((+endDate - +startDate) / GUN) + 1;
    if (dto.hours > gun * GUNLUK_SAAT) throw new BadRequestException(`${gun} günlük eğitim en çok ${gun * GUNLUK_SAAT} saat olabilir. Tarihleri ya da süreyi düzeltin.`);
    return { name: dto.name.trim(), provider: dto.provider?.trim() || null, hours: dto.hours, startDate, endDate };
}

type Ucretli = { status: string; tahminiUcret: Prisma.Decimal | null; ucret: Prisma.Decimal | null };
export const tutar = (d: Prisma.Decimal | number | null) => (d === null ? null : Number(d));
/** Girilen ücret eğitim bitmeden tahmindir, bittikten sonra ödenen tutardır. */
export const ucretBilgisi = (ucret: number, bitti: boolean) => (bitti ? { ucret } : { tahminiUcret: ucret, ucret: null });
/** Yöneticinin göreceği iletilerin sonuna eklenen tutar */
export const ucretYaz = (e: Ucretli) => {
    const [odenen, tahmini] = [tutar(e.ucret), tutar(e.tahminiUcret)];
    return odenen ? `, ödenen ücret ${tl(odenen)}` : odenen === null && tahmini ? `, tahmini ücret ${tl(tahmini)}` : '';
};
/** Onaylanmış ama kesinleşmemiş ücret. Kişi bunu bekletirken eğitim daha tamamlanmamıştır. */
const KESINLESMEYEN: string[] = [EGITIM.PLANLANDI, EGITIM.KATILIM];
export const harcanan = (e: Ucretli) => (KESINLESMEYEN.includes(e.status) ? 0 : tutar(e.ucret) ?? 0);
export const planlanan = (e: Ucretli) => (KESINLESMEYEN.includes(e.status) ? tutar(e.ucret) ?? tutar(e.tahminiUcret) ?? 0 : 0);
/** Harcamaya giren durumlar. Katılınmayan ve iptal edilen eğitimin iade alınmayan ücreti de harcamadır. */
export const UCRETLI_EGITIM: string[] = [EGITIM.PLANLANDI, EGITIM.KATILIM, EGITIM.TAMAM, EGITIM.KATILMADI, EGITIM.IPTAL];
/** Onayı alınmış, ücreti ödenmiş olabilecek eğitim. Kaydı silinirse harcama da görünmez olur. */
export const ucretiOnayli = (k: { status: string; onayTarihi: Date | null; tahminiUcret: Prisma.Decimal | null }) => (k.status === EGITIM.PLANLANDI || k.status === EGITIM.KATILIM) && !!k.onayTarihi && !!tutar(k.tahminiUcret);
