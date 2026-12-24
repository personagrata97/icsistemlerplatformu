export type KutlamaTuru = 'DOGUM_GUNU' | 'KIDEM' | 'TERFI';
export interface Kutlama { anahtar: string; tur: KutlamaTuru; gun: string; yil?: number; unvan?: string }
export interface Kutlanan {
    id: string; birthDay: string | null; jobStartDate: string | null;
    promotions: { id: string; title: string; promotionDate: Date }[];
}

const GUN = 864e5;
/** Hafta sonuna denk gelen gün pazartesi de kutlanabilsin */
const GUN_PENCERESI = 3;
const TERFI_PENCERESI = 7;

const artikYil = (y: number) => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;
/** Ayın ve günün bu yılki ya da geçen yılki son gelişi; 29 Şubat, artık olmayan yılda 28 Şubat'ta kutlanır. */
function sonGelis(ayGun: string, bugun: number): number {
    const yil = new Date(bugun).getUTCFullYear();
    const gelis = (y: number) => { const [ay, gun] = (ayGun === '02-29' && !artikYil(y) ? '02-28' : ayGun).split('-').map(Number); return Date.UTC(y, ay - 1, gun); };
    return gelis(yil) <= bugun ? gelis(yil) : gelis(yil - 1);
}
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Doğum gününde yıl tutulmaz, yaş hesaplanmaz. */
export function kutlamalari(kisi: Kutlanan, simdi = new Date()): Kutlama[] {
    const bugun = Date.UTC(simdi.getFullYear(), simdi.getMonth(), simdi.getDate());
    const liste: Kutlama[] = [];
    for (const t of kisi.promotions) {
        const gun = Date.UTC(t.promotionDate.getFullYear(), t.promotionDate.getMonth(), t.promotionDate.getDate());
        if (gun <= bugun && bugun - gun <= TERFI_PENCERESI * GUN) liste.push({ anahtar: `TERFI-${t.id}`, tur: 'TERFI', gun: iso(gun), unvan: t.title });
    }
    if (kisi.birthDay) {
        const gun = sonGelis(kisi.birthDay, bugun);
        if (bugun - gun <= GUN_PENCERESI * GUN) liste.push({ anahtar: `DOGUM-${kisi.id}-${iso(gun).slice(0, 4)}`, tur: 'DOGUM_GUNU', gun: iso(gun) });
    }
    const bas = /^(\d{4})-(\d{2}-\d{2})/.exec(kisi.jobStartDate ?? '');
    if (bas) {
        const gun = sonGelis(bas[2], bugun), yil = Number(iso(gun).slice(0, 4)) - Number(bas[1]);
        if (yil >= 1 && bugun - gun <= GUN_PENCERESI * GUN) liste.push({ anahtar: `KIDEM-${kisi.id}-${iso(gun).slice(0, 4)}`, tur: 'KIDEM', gun: iso(gun), yil });
    }
    return liste;
}

/** "AA-GG" biçiminde, takvimde olan bir gün mü? */
export const ayGunGecerli = (d: string) => /^\d{2}-\d{2}$/.test(d) && iso(Date.parse(`2024-${d}T00:00:00Z`) || 0) === `2024-${d}`;
