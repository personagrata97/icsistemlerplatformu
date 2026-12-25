import type { BulguSureleri } from './parametre-api';

/** backend/src/audit/bulgu-suresi.ts ile aynı sonucu verir; aynılığı bulgu-suresi.spec.ts denetler. Kesin denetimi sunucu yapar. */
export function enFazlaGun(k: BulguSureleri, risk: string, cozum?: string, sube = false): number {
    const satir = k.maxDaysMatrix[risk] ?? k.maxDaysMatrix['Orta'], sure = satir[cozum ?? ''] ?? Math.max(...Object.values(satir));
    return sube ? Math.min(sure, k.branchMaxDays) : sure;
}

/** Kabul edilecek son gün: pay yalnızca risk ve çözüm kategorisi süresine eklenir, şube üst sınırına eklenmez. */
function sonGun(k: BulguSureleri, risk: string, cozum?: string, sube = false): number {
    const sure = enFazlaGun(k, risk, cozum) + k.toleranceDays;
    return sube ? Math.min(sure, k.branchMaxDays) : sure;
}

export function yilSonundaMi(k: BulguSureleri, tarih: string): boolean {
    if (!k.yearEndBlackoutEnabled) return false;
    const [, ay, g] = tarih.slice(0, 10).split('-').map(Number), x = ay * 100 + g;
    const bas = k.yearEndBlackoutStartMonth * 100 + k.yearEndBlackoutStartDay, son = k.yearEndBlackoutEndMonth * 100 + k.yearEndBlackoutEndDay;
    return bas <= son ? x >= bas && x <= son : x >= bas || x <= son;
}

const gunYaz = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Bugünden başlayarak verilebilecek en geç termin. Yıl sonu dönemine denk gelirse dönemden önceki güne çekilir. */
export function enGecTermin(k: BulguSureleri, risk: string, cozum?: string, sube = false, bugun = new Date()): string | null {
    const d = new Date(bugun);
    d.setDate(d.getDate() + enFazlaGun(k, risk, cozum, sube));
    while (yilSonundaMi(k, gunYaz(d)) && d > bugun) d.setDate(d.getDate() - 1);
    return yilSonundaMi(k, gunYaz(d)) ? null : gunYaz(d);
}

/** Seçilen terminin neden kabul edilmeyeceği */
export function terminHatasi(k: BulguSureleri, termin: string, risk: string, cozum?: string, sube = false, bugun = new Date()): string | null {
    if (!termin) return null;
    if (yilSonundaMi(k, termin)) return 'Yıl sonu dönemine termin verilemez.';
    const enFazla = enFazlaGun(k, risk, cozum, sube), sure = Math.round((Date.parse(termin.slice(0, 10)) - Date.parse(gunYaz(bugun))) / 86400000);
    if (sure <= sonGun(k, risk, cozum, sube)) return null;
    return enFazla ? `En fazla ${enFazla} gün süre verilebilir; seçtiğiniz termin ${sure} gün sonra.` : 'Bu bulgu tebliğ edildiği gün giderilir.';
}
