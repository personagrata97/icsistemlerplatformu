/** Kişinin bir birimde çalıştığı süre. Başlangıcı bilinmiyorsa null, sürüyorsa bitiş null. */
export interface CalismaDonemi { birim: string; bas: Date | null; son: Date | null }

export interface GorevKaydi { type: string | null; department: string | null; previousDepartment?: string | null; promotionDate: Date; endDate: Date | null }
export interface DeneyimKaydi { companyName: string; department: string | null; startDate: Date; endDate: Date | null }
export interface SemaBirimi { id: string; name: string; parentId: string | null }

export const sade = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
const GECICI = /^geçici/i;

/** Görev değişikliği ve kurum içi deneyim kayıtlarından kişinin hangi birimde ne zaman çalıştığı */
export function calismaDonemleri(gorevler: GorevKaydi[], deneyimler: DeneyimKaydi[], kurumAdlari: string[], bugunkuBirim?: string | null): CalismaDonemi[] {
    const donemler: CalismaDonemi[] = [];
    const kalici = gorevler.filter(g => !GECICI.test(g.type ?? '')).sort((a, b) => +a.promotionDate - +b.promotionDate);
    const birimli = kalici.filter(g => g.department);
    birimli.forEach((g, i) => {
        const sonraki = birimli.slice(i + 1).find(x => sade(x.department) !== sade(g.department));
        // Aynı birimdeki terfi dönemi bölmez; birimi yazılmamış son kayıtta kişinin bugünkü birimine bakılmaz.
        donemler.push({ birim: g.department!, bas: g.promotionDate, son: sonraki?.promotionDate ?? null });
    });
    for (const g of kalici) if (g.previousDepartment && sade(g.previousDepartment) !== sade(g.department)) donemler.push({ birim: g.previousDepartment, bas: null, son: g.promotionDate });
    for (const g of gorevler) if (GECICI.test(g.type ?? '') && g.department) donemler.push({ birim: g.department, bas: g.promotionDate, son: g.endDate });
    const kurum = kurumAdlari.map(sade).filter(Boolean);
    for (const d of deneyimler) if (d.department && kurum.some(k => sade(d.companyName).includes(k))) donemler.push({ birim: d.department, bas: d.startDate, son: d.endDate });
    if (bugunkuBirim) donemler.push({ birim: bugunkuBirim, bas: null, son: null });
    return donemler;
}

/**
 * Denetlenen birimle birlikte sayılan birimler: kendisi, altındaki bütün birimler ve bağlı olduğu üst birimler.
 * Şemanın en üstü (Yönetim Kurulu, Genel Müdürlük) sayılmaz; sayılsaydı orada çalışan kimse hiçbir birimi denetleyemezdi.
 */
export function ilgiliBirimler(birim: string, sema: SemaBirimi[]): Set<string> {
    const adlar = new Set([sade(birim)]), kendisi = sema.find(b => sade(b.name) === sade(birim));
    if (!kendisi) return adlar;
    const gorulen = new Set([kendisi.id]), sirada = [kendisi.id];
    while (sirada.length) {
        const ust = sirada.pop();
        for (const b of sema) if (b.parentId === ust && !gorulen.has(b.id)) { gorulen.add(b.id); sirada.push(b.id); adlar.add(sade(b.name)); }
    }
    for (let ust = sema.find(b => b.id === kendisi.parentId); ust?.parentId && !gorulen.has(ust.id); ust = sema.find(b => b.id === ust!.parentId)) { gorulen.add(ust.id); adlar.add(sade(ust.name)); }
    return adlar;
}

/** Ayın son günü taşmaz: 31 Ağustos'tan altı ay sonrası 28 Şubat'tır. */
export const ayEkle = (t: Date, ay: number) => { const y = new Date(t), gun = y.getDate(); y.setDate(1); y.setMonth(y.getMonth() + ay); y.setDate(Math.min(gun, new Date(y.getFullYear(), y.getMonth() + 1, 0).getDate())); return y; };

/** Denetim başladığında yasak süresi dolmamış dönem; birden çoksa en geç biteni. Denetim bittikten sonra başlayacak görev engel değildir. Süre sıfırsa yalnızca denetim başladığında hâlâ o birimde çalışan kişi engellenir. */
export function engelleyenDonem(donemler: CalismaDonemi[], ilgili: Set<string>, denetim: { bas: Date; son: Date | null }, ay: number): CalismaDonemi | null {
    const uyan = donemler.filter(d => ilgili.has(sade(d.birim)) && (!d.bas || d.bas <= (denetim.son ?? denetim.bas)) && (!d.son || ayEkle(d.son, ay) > denetim.bas));
    return uyan.sort((a, b) => (b.son ? +b.son : Infinity) - (a.son ? +a.son : Infinity))[0] ?? null;
}
