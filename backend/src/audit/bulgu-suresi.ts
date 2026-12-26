import { BadRequestException } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { ozelligi } from '../common/listeler/listeler';
import { getActiveGovernanceConfig, type GovernanceFindingPolicyConfig } from '../common/governance-config.types';

type Kurallar = GovernanceFindingPolicyConfig;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const kurallar = (): Kurallar => getActiveGovernanceConfig().findingPolicy;

/** Kurumun takvimindeki gün (YYYY-AA-GG); sunucunun saat diliminden etkilenmez. */
const gun = (t: Date | string): string => (typeof t === 'string' ? t.slice(0, 10) : t.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }));
export const gunFarki = (ilk: Date | string, son: Date | string) => Math.round((Date.parse(gun(son)) - Date.parse(gun(ilk))) / 86400000);

/** Bulguya verilebilecek en uzun süre. Çözüm kategorisi seçilmemişse o risk seviyesindeki en uzun süre geçerlidir. */
export function enFazlaGun(k: Kurallar, risk: string, cozum?: string | null, sube = false): number {
    const satir = k.maxDaysMatrix[risk] ?? k.maxDaysMatrix['Orta'], sure = satir[cozum ?? ''] ?? Math.max(...Object.values(satir));
    return sube ? Math.min(sure, k.branchMaxDays) : sure;
}

/** Kabul edilecek son gün: pay yalnızca risk ve çözüm kategorisi süresine eklenir, şube üst sınırına eklenmez. */
export function sonGun(k: Kurallar, risk: string, cozum?: string | null, sube = false): number {
    const sure = enFazlaGun(k, risk, cozum) + k.toleranceDays;
    return sube ? Math.min(sure, k.branchMaxDays) : sure;
}

/** Yıl sonu dönemi yılı aşabilir (1 Aralık - 15 Ocak). */
export function yilSonundaMi(k: Kurallar, tarih: Date | string): boolean {
    if (!k.yearEndBlackoutEnabled) return false;
    const [, ay, g] = gun(tarih).split('-').map(Number), x = ay * 100 + g;
    const bas = k.yearEndBlackoutStartMonth * 100 + k.yearEndBlackoutStartDay, son = k.yearEndBlackoutEndMonth * 100 + k.yearEndBlackoutEndDay;
    return bas <= son ? x >= bas && x <= son : x >= bas || x <= son;
}
export const yilSonuDonemi = (k: Kurallar) => `${k.yearEndBlackoutStartDay} ${AYLAR[k.yearEndBlackoutStartMonth - 1]} - ${k.yearEndBlackoutEndDay} ${AYLAR[k.yearEndBlackoutEndMonth - 1]}`;

function yilSonuKontrolu(tarih: Date | string) {
    if (yilSonundaMi(kurallar(), tarih)) throw new BadRequestException(`Yıl sonu dönemine (${yilSonuDonemi(kurallar())}) termin verilemez. Başka bir tarih seçin.`);
}

/** Bulgu ve birim yanıtındaki terminler aynı kurallarla denetlenir. Süre tebliğden, tebliğ edilmemişse bugünden sayılır. */
export function terminKontrolu({ termin, baslangic, risk, cozum, sube }: { termin: Date | string; baslangic?: Date | string | null; risk?: string | null; cozum?: string | null; sube?: boolean }): void {
    const k = kurallar(), sure = gunFarki(baslangic ?? new Date(), termin), enFazla = enFazlaGun(k, risk || 'Orta', cozum, sube);
    yilSonuKontrolu(termin);
    if (sure > sonGun(k, risk || 'Orta', cozum, sube)) {
        throw new BadRequestException(enFazla ? `Bu bulgu için en fazla ${enFazla} gün süre verilebilir; seçtiğiniz termin ${sure} gün sonra.` : 'Bu bulgu tebliğ edildiği gün giderilir. Termin olarak aynı günü seçin.');
    }
}

/** İlk uzatmanın süresi riske göre sınırlıdır; sonrakiler için bağlı Genel Müdür Yardımcısının onayı aranır. */
export function uzatmaKontrolu({ risk, sira, eklenen, yeniTermin, ustOnay }: { risk: string; sira: number; eklenen: number; yeniTermin: Date; ustOnay?: boolean }): void {
    const k = kurallar(), enFazla = k.extensionDays[risk] ?? k.extensionDays['Yüksek'];
    yilSonuKontrolu(yeniTermin);
    if (sira > k.maxExtensions) throw new BadRequestException(k.maxExtensions ? `Bir bulguda en fazla ${k.maxExtensions} kez süre uzatılabilir.` : 'Bulgularda süre uzatılmıyor.');
    if (sira > 1 && k.secondExtensionNeedsApproval && !ustOnay) throw new BadRequestException('İlkinden sonraki süre uzatmaları için bağlı Genel Müdür Yardımcısının onayı gerekir.');
    if (sira === 1 && eklenen > enFazla + k.toleranceDays) throw new BadRequestException(`${risk} riskli bulguda süre ilk seferde en fazla ${enFazla} gün uzatılabilir.`);
}

/** Şube bulguları için ayrı üst sınır vardır. Şube olduğu önce organizasyon yapısından, birim orada yoksa denetim evreninden anlaşılır. */
export async function subeMi(db: Pick<PrismaClient, 'orgUnit' | 'auditableUnit'>, denetimTuru?: string | null, ...birimler: (string | null | undefined)[]): Promise<boolean> {
    if (ozelligi('DENETIM_TURU', denetimTuru) === 'SUBE') return true;
    const adlar = birimler.filter((b): b is string => !!b), name = { in: adlar };
    if (!adlar.length) return false;
    const [yapi, evren] = await Promise.all([db.orgUnit.findMany({ where: { name }, select: { name: true, type: true } }), db.auditableUnit.findMany({ where: { name }, select: { name: true, type: true } })]);
    return adlar.some(ad => {
        const birim = yapi.find(b => b.name === ad);
        return birim ? ozelligi('BIRIM_TURU', birim.type) === 'SUBE' : evren.some(b => b.name === ad && b.type === 'Şube');
    });
}
