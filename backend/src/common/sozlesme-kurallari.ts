/**
 * Tasarruf finansman sözleşmesinin ortak tanımları. Denetim örneklemesi (kural motoru) ile risk göstergeleri
 * aynı sözleşmeye aynı ölçüyle bakar; vade sınırı, aktiflik ve risk grubu yalnızca burada tanımlanır.
 */
export const KONUT_AZAMI_VADE = 120;
export const TASIT_AZAMI_VADE = 60;
export const ASGARI_GRUP_DOLULUGU = 40;

/** Sona ermemiş sözleşme: ödemesi süren ve takibe düşen sözleşmeler */
export const YASAYAN_DURUMLAR = ['AKTIF', 'TAKIPTE'];
export function aktifMi(s: { durum: string; iptal: boolean }): boolean {
    return !s.iptal && YASAYAN_DURUMLAR.includes(s.durum);
}

/** Aynı risk grubundaki müşteriler tek kişi sayılır; grubu bilinmeyen müşteri tek başınadır. */
export const riskGrubuAnahtari = (s: { riskGrubuKodu: string | null; musteriId: string }) => (s.riskGrubuKodu ? `G:${s.riskGrubuKodu}` : `M:${s.musteriId}`);

/**
 * Finansman dönemi vadesinin azami süreye uygunluğu. Finansman dönemi toplam vadeden uzun olamaz;
 * bu yüzden toplam vade sınırın altındaysa sözleşme uygundur. Karar için gereken alan boşsa adı döner.
 */
export function vadeSiniri(s: { finansmanKonusu: string | null; finansmanVadesi: number | null; vade: number }): 'UYGUN' | 'ASIYOR' | 'KONU_EKSIK' | 'VADE_EKSIK' {
    const enDusukSinir = s.finansmanKonusu && s.finansmanKonusu !== 'TASIT' ? KONUT_AZAMI_VADE : TASIT_AZAMI_VADE;
    const enYuksekSinir = s.finansmanKonusu === 'TASIT' ? TASIT_AZAMI_VADE : KONUT_AZAMI_VADE;
    const vade = s.finansmanVadesi ?? s.vade;
    if (vade <= enDusukSinir) return 'UYGUN';
    if (s.finansmanVadesi === null) return 'VADE_EKSIK';
    return vade > enYuksekSinir ? 'ASIYOR' : 'KONU_EKSIK';
}
