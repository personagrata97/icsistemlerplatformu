/** Teftişe bulgu adayı veren kayıtlar. MASAK şüpheli işlem kayıtları ile etik bildirimler gizlidir, aday olamaz. */
export const ADAY_KAYNAGI = { RISK_UYARISI: 'RISK_UYARISI', KONTROL_EKSIKLIGI: 'KONTROL_EKSIKLIGI' } as const;
export const ADAY_KARARI = { BULGU: 'BULGU', GEREK_GORULMEDI: 'GEREK_GORULMEDI' } as const;
export const ADAY_DURUMU = { BEKLIYOR: 'BEKLIYOR', ...ADAY_KARARI } as const;

export interface BulguAdayi {
    kaynakTuru: string;
    kaynakId: string;
    kod: string | null;
    baslik: string;
    aciklama: string;
    birim: string | null;
    risk: string;
    tarih: Date;
    durum: string;
    gerekce: string | null;
    kararVeren: string | null;
    kararTarihi: Date | null;
    bulgu: { id: string; code: string | null } | null;
}

interface Karar { karar: string; gerekce: string | null; tarih: Date; kararVeren: { displayName: string | null } | null; bulgu: { id: string; code: string | null; isDeleted: boolean } | null }

/** Açılan bulgu silinmişse aday yeniden değerlendirme bekler. */
export function adayKarari(k?: Karar | null): Pick<BulguAdayi, 'durum' | 'gerekce' | 'kararVeren' | 'kararTarihi' | 'bulgu'> {
    const gecerli = k && (k.karar !== ADAY_KARARI.BULGU || (k.bulgu && !k.bulgu.isDeleted));
    if (!gecerli) return { durum: ADAY_DURUMU.BEKLIYOR, gerekce: null, kararVeren: null, kararTarihi: null, bulgu: null };
    return { durum: k.karar, gerekce: k.gerekce, kararVeren: k.kararVeren?.displayName ?? null, kararTarihi: k.tarih, bulgu: k.bulgu && { id: k.bulgu.id, code: k.bulgu.code } };
}
