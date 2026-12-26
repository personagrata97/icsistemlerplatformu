// Bulgu durumları. Sunucudaki backend/src/audit/finding-workflow.ts ile aynıdır (finding-workflow.spec.ts denetler).

export const BULGU = {
    TASLAK: 'Taslak',
    GOZETIMDE: 'Gözetim Onayında',
    MUDURDE: 'Müdür Onayında',
    REVIZYON: 'Revizyon Gerekli',
    TEBLIGE_HAZIR: 'Tebliğe Hazır',
    TEBLIG_EDILDI: 'Tebliğ Edildi',
    BIRIM_YANITLADI: 'Birim Yanıtladı',
    TAKIPTE: 'Takip Ediliyor',
    TARIHI_GECMIS: 'Tarihi Geçmiş',
    DOGRULAMADA: 'Doğrulama Bekliyor',
    TAMAMLANDI: 'Tamamlandı',
    RISK_KABUL: 'Risk Kabul Edildi',
    DENETIMDE_GIDERILDI: 'Denetim Esnasında Giderildi',
    SILME_ONAYINDA: 'Silinme Onayı Bekliyor',
    SILINDI: 'Silindi',
} as const;

/** Başka işlem beklemeyen durumlar */
export const SONUCLANMIS: string[] = [BULGU.TAMAMLANDI, BULGU.RISK_KABUL, BULGU.DENETIMDE_GIDERILDI];
/** Açık bulgu sayılmayan durumlar */
export const ACIK_SAYILMAYAN: string[] = [...SONUCLANMIS, BULGU.TASLAK, BULGU.SILME_ONAYINDA, BULGU.SILINDI];
export const ONAY_BEKLEYEN: string[] = [BULGU.GOZETIMDE, BULGU.MUDURDE];
export const TAKIPTEKI: string[] = [BULGU.TAKIPTE, BULGU.TARIHI_GECMIS, BULGU.DOGRULAMADA];

/** Açık sayılan bütün durumlar */
export const acikDurumlar: string[] = Object.values(BULGU).filter(d => !ACIK_SAYILMAYAN.includes(d));
export const acikBulguMu = (b: { status: string }) => !ACIK_SAYILMAYAN.includes(b.status);

/** Bulgu listesini verilen durumlarla açan adres */
export const bulguListesi = (durumlar: string[], { risk = [], yil, birim }: { risk?: string[]; yil?: number; birim?: string } = {}) =>
    `/audit/findings?${new URLSearchParams({ ...(durumlar.length && { status: durumlar.join(',') }), ...(risk.length && { risk: risk.join(',') }), ...(yil && { yil: String(yil) }), ...(birim && { birim }) })}`;

/** Süzgeçlerde sunulan durumlar, akış sırasıyla */
export const BULGU_DURUM_SECENEKLERI = Object.values(BULGU).filter(d => d !== BULGU.SILINDI).map(d => ({ value: d, label: d }));

/** Metin yalnızca onaya gönderilmeden önce ya da revizyonda değişir. */
export const bulguDuzenlenebilir = (b: { status: string; notificationDate?: string | null }) =>
    ([BULGU.TASLAK, BULGU.REVIZYON] as string[]).includes(b.status) && !b.notificationDate;

/** Akış çizelgesi: adımlar ve bulgunun bulunduğu adım */
export function bulguAdimlari(b: { status: string; previousStatus?: string | null; notificationDate?: string | null }): { adimlar: string[]; sira: number } {
    const durum = b.status === BULGU.SILME_ONAYINDA ? b.previousStatus ?? BULGU.TASLAK : b.status;
    const son = SONUCLANMIS.includes(durum) ? durum : BULGU.TAMAMLANDI;
    const adimlar = [BULGU.TASLAK, BULGU.GOZETIMDE, BULGU.MUDURDE, BULGU.TEBLIGE_HAZIR, BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI, BULGU.TAKIPTE, BULGU.DOGRULAMADA, son];
    // Bu iki sonuçta sonraki adımların hepsi geçilmez, geçilmeyen adım tamamlanmış gibi görünmez.
    if (durum === BULGU.RISK_KABUL || durum === BULGU.DENETIMDE_GIDERILDI) {
        const gecilen = adimlar.slice(0, adimlar.indexOf(durum === BULGU.RISK_KABUL ? BULGU.BIRIM_YANITLADI : BULGU.TEBLIGE_HAZIR));
        return { adimlar: [...gecilen, son], sira: gecilen.length };
    }
    if (durum === BULGU.REVIZYON) return { adimlar, sira: b.notificationDate ? adimlar.indexOf(BULGU.BIRIM_YANITLADI) : 0 };
    if (durum === BULGU.TARIHI_GECMIS) return { adimlar, sira: adimlar.indexOf(BULGU.TAKIPTE) };
    return { adimlar, sira: Math.max(0, adimlar.indexOf(durum as any)) };
}

export const itirazBekliyor = (durum: string) => durum === 'BEKLEMEDE' || durum === 'INCELEMEDE';
export const ITIRAZ_DURUMU: Record<string, string> = {
    BEKLEMEDE: 'Beklemede',
    INCELEMEDE: 'İncelemede',
    KABUL_EDILDI: 'Kabul Edildi',
    REDDEDILDI: 'Reddedildi',
};
