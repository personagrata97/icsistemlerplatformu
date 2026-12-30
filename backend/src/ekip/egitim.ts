import { BadRequestException } from '@nestjs/common';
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
